---
title: 'WeChat Mini Program Payments with IEPay: What Actually Works'
date: 2026-12-02
tags:
  - WeChat Mini Programs
  - Payments
  - New Zealand
description: Integrating IEPay with a WeChat Mini Program, from V2 prepayment and V3 payment queries to reconciling a 203-cent refund reported as 202.99999999999997.
outline: deep
aside: true
---

# WeChat Mini Program Payments with IEPay: What Actually Works

<!-- DESC SEP -->

V2 prepayment got the WeChat payment sheet open. By the time we went live, we'd also worked out how to reconcile a 250-cent order that cost the buyer 254 cents and a 203-cent refund that IEPay reported as `202.99999999999997`.

<!-- DESC SEP -->

When a WeChat Mini Program settles in NZD for a New Zealand business, you cannot sign up for a domestic mainland China WeChat Pay merchant account directly and have to go through a local acquirer. [IEPay](https://mypaynz.com/) is a common local gateway: buyers pay in RMB inside WeChat, merchants settle in NZD, and WeChat Mini Program payments use payment type `IE0026`.

The Mini Program signs the buyer in and sends their `openid` to our backend. We create the prepayment, save the WeChat payment parameters, and query IEPay for the amount due. Once the buyer confirms the amount, the Mini Program calls [`wx.requestPayment`](https://pay.wechatpay.cn/doc/v3/merchant/4012791898) to open the payment sheet. When IEPay sends its payment callback, we query the transaction again to confirm how much the buyer paid.

The trouble is the API itself. **Follow IEPay's docs and put everything on V3, and the WeChat payment sheet will never open.** The setup that actually works is **V2 for prepayment, and V3 for status queries and refunds**:

| Action             | Version | Endpoint                                   | Method & Payload                           | Signature                                                                               |
| ------------------ | ------- | ------------------------------------------ | ------------------------------------------ | --------------------------------------------------------------------------------------- |
| Create prepayment  | V2      | `https://a.mypaynz.com/wechatApi/mini_pay` | `POST` `application/x-www-form-urlencoded` | MD5                                                                                     |
| Query transaction  | V3      | `https://mypaynz.com/api/v3/query`         | `GET` query string                         | SHA256                                                                                  |
| Refund transaction | V3      | `https://mypaynz.com/api/v3/refund`        | `POST` `multipart/form-data`               | SHA256                                                                                  |
| Async callback     | Shared  | Your `notify_url`                          | `GET` query string                         | Per [callback docs](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes)     |

V2 and V3 do not even share a domain: prepayment hits `a.mypaynz.com`, while query and refund hit `mypaynz.com`. Three endpoints manage to use three different payload encodings and two signature algorithms, so keep the client code strictly separated.

## Unbound AppID? V3 just throws HTTP 500

With the merchant ID and API key ready, we built a request from the [V3 transaction docs](https://docs.mypaynz.com/1-rest-api/4-transaction/) and called `POST https://mypaynz.com/api/v3/payment`. The gateway threw back `HTTP 500` with `{"message":"Server Error"}`. Querying `/api/v3/query` with the same order reference returned error code `107` and `Data not exist.`.

Guessing request fields against a generic 500 gets nowhere. We emailed IEPay support with the merchant ID, payment type `IE0026`, Mini Program AppID, order reference, NZD 2.00 amount, and exact UTC timestamp. Support replied the next morning that the Mini Program AppID binding application had never been filed with WeChat. They submitted it on our behalf and quoted 3 to 5 business days; WeChat finished the binding by the next morning.

Before debugging code against 500s, have IEPay confirm that `IE0026` is active and that your Mini Program AppID is bound on WeChat's side. Keep the `appid` in your request, the AppID registered with IEPay, and the Mini Program build under test identical, and fetch `openid` from that same Mini Program. Your test build also needs access to your backend, and IEPay needs public internet access to `notify_url`.

## V3 omits pay_param, while the working V2 doc says "coming soon"

Open the V3 create-transaction doc and you will see `openid` and `mini_appid` right in the parameter table, marked `ONLY required when pay_type is WeChat Mini`. Anyone reading that page will start with V3.

Once the AppID binding cleared, we retried `/api/v3/payment` with the same NZD 2.00 test order. The 500 disappeared, the request succeeded, and `/api/v3/query` showed the order as `Unpay`. **The response still had no `pay_param` for opening WeChat's payment sheet**, and `/api/v3/query` did not return it either. Without those parameters, nothing opens on the client. On top of that, we sent `amount=200`, yet the query returned `203`.

We emailed support with the order reference, retry timestamp, and two specific questions: was the extra 3 cents a surcharge and which field should we reconcile against, and how do we retrieve `pay_param` for an existing unpaid order so a buyer can retry?

Four hours later, this arrived:

> You can visit the website https://docs.mypaynz.com/. For technical questions, please refer to this website.

I went back through that exact site. The V3 docs never say Mini Program prepayment lacks payment parameters. The endpoint that actually returns them sits under V2 as [WeChat Mini Program Create Transaction](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction) at `POST https://a.mypaynz.com/wechatApi/mini_pay`, where every code example and the success response sample read `coming soon`.

| Time           | From          | Summary                                                                                                         |
| -------------- | ------------- | --------------------------------------------------------------------------------------------------------------- |
| 30 Nov, 17:31  | Us            | Sent merchant info, order ref, NZD 2.00 amount, and UTC time; reported HTTP 500 on `/api/v3/payment` and 107    |
| 1 Dec, 10:05   | IEPay Support | Found no Mini Program AppID binding application on file; submitted it to WeChat and quoted 3–5 business days    |
| 2 Dec, 10:30   | IEPay Support | Confirmed WeChat backend showed binding complete                                                                |
| 2 Dec, 11:41   | Us            | Retried and saw order created without `pay_param` and amount bumped 200 to 203; asked about reconciliation/retry |
| 2 Dec, 16:00   | IEPay Support | Replied with `https://docs.mypaynz.com/` and pointed technical questions to the docs                            |
| 2 Dec, 17:56   | Us            | Got V2 prepayment + V3 query/refund working via live testing, completed a payment and refund, and closed out    |

With the docs blank, we tested the V2 contract directly. `POST https://a.mypaynz.com/wechatApi/mini_pay` takes `application/x-www-form-urlencoded` with header `X-Requested-With: XMLHttpRequest`. The form fields are `mid`, `out_trade_no`, integer cents in `total_fee`, `pay_type=IE0026`, `appid`, `openid`, `goods`, `goods_detail`, `notify_url`, `return_url`, `expired`, and `version=v1`. Sign it per [IEPay's authentication docs](https://docs.mypaynz.com/1-rest-api/1-authentication/) by sorting fields alphabetically, joining raw values as `key=value&...`, appending the API key, and hashing with MD5.

A successful call returns `code: 200` and a `data` object containing `appId` plus `timeStamp`, `nonceStr`, `package`, `signType`, and `paySign` for `wx.requestPayment`. Verify that `appId` matches your Mini Program, keep the `prepay_id=` prefix inside `package`, and pass the five fields to the client. With the same merchant and Mini Program, switching to this endpoint popped the WeChat payment sheet open on the first try.

::: details Tested V2 prepayment request and response

```bash
curl 'https://a.mypaynz.com/wechatApi/mini_pay' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --data-urlencode 'mid=YOUR_MERCHANT_ID' \
  --data-urlencode 'out_trade_no=00000000000000000000000000000001' \
  --data-urlencode 'total_fee=250' \
  --data-urlencode 'pay_type=IE0026' \
  --data-urlencode 'appid=YOUR_MINI_PROGRAM_APPID' \
  --data-urlencode 'openid=BUYER_OPENID' \
  --data-urlencode 'goods=Avocados' \
  --data-urlencode 'goods_detail=Avocado order' \
  --data-urlencode 'notify_url=https://shop.example.com/api/payment/notify' \
  --data-urlencode 'return_url=https://shop.example.com/payment-return.html' \
  --data-urlencode 'expired=3599' \
  --data-urlencode 'version=v1' \
  --data-urlencode 'sign=YOUR_MD5_SIGNATURE'
```

```json
{
  "code": 200,
  "data": {
    "appId": "YOUR_MINI_PROGRAM_APPID",
    "timeStamp": "1796200000",
    "nonceStr": "DEMO_NONCE",
    "package": "prepay_id=DEMO_PREPAY_ID",
    "signType": "MD5",
    "paySign": "DEMO_WECHAT_PAY_SIGNATURE"
  }
}
```

:::

We tried closing the payment sheet and tapping Pay again. The V3 query didn't return the WeChat payment parameters, so we save the `data` from the first V2 prepayment. On a retry, we query the same `out_trade_no`. If the transaction is still unpaid, the amount matches the original gateway quote, and our payment record hasn't expired, we can reuse the saved parameters.

## Query IEPay for the total before opening the payment sheet

On the 200-cent test order from our email, IEPay returned `data.amount=203`. The transaction was still `Unpay` at the time. Those 203 cents were the amount due. Later we bought NZD 2.50 worth of avocados, and the WeChat receipt showed NZD 2.54. The callback arrived and the query showed a paid transaction, yet our order still said “Awaiting payment.” Our backend had compared the 250-cent order price with the 254 cents the gateway had collected.

In mainland China, scanning a WeChat QR code usually charges the quoted price while merchants absorb [WeChat Pay's processing fee](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml). In New Zealand, passing channel fees on to shoppers as a _payment surcharge_ is routine—tapping a debit card often costs extra while inserting it via EFTPOS avoids the fee. New Zealand's [Commerce Commission guidance on payments](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/) recommends offering a surcharge-free option and folding unavoidable online fees into the upfront total.

We first calculated the surcharge at 1.5% and rounded to the nearest cent. Later we tried rounding up. Both formulas fit those two orders, which left us guessing how IEPay calculated its fees. In production, we still round 1.5% up to the next cent for the checkout estimate. We ask IEPay for the amount due and, after payment, the amount collected.

**Before payment, get the quote.** Take the avocado order. We still send the order price in V2 as `total_fee=250`. As soon as we have the WeChat payment parameters, we call the [V3 query endpoint](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction) with the same merchant reference. We check the reference and payment type, then save the unpaid transaction's `data.amount`, 254 cents, as the quote for this payment. If it differs from the amount the buyer confirmed, we show the new total and ask them to confirm it before opening the payment sheet.

**After payment, confirm the charge.** When the `GET` callback arrives, we verify its signature and query IEPay again. Top-level `success: true` and `status: true` mean the lookup succeeded. The transaction state is in `data.status`. We check the merchant reference (`out_trade_no`), payment type (`pay_type`), and gateway transaction ID (`trade_no`). Once the transaction is paid (`1`) or settled (`3`) and `data.amount` matches the saved quote to the cent, we record the 254-cent payment and reply with plain-text `SUCCESS`. A duplicate callback won't credit the order twice.

One of our regression tests uses a simulated NZD 19.50 order. The checkout estimate is NZD 19.80 and the gateway quotes NZD 19.79. The buyer has to confirm 19.79 to continue. If the query after payment comes back with 19.80, reconciliation fails even though the amount matches our original estimate.

::: details V3 query request and response

```bash
curl --get 'https://mypaynz.com/api/v3/query' \
  --header 'Content-Type: application/json' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --data-urlencode 'mid=YOUR_MERCHANT_ID' \
  --data-urlencode 'out_trade_no=00000000000000000000000000000001' \
  --data-urlencode 'sign=YOUR_QUERY_SHA256_SIGNATURE' \
  --data-urlencode 'sign_type=SHA256'
```

```json
{
  "success": true,
  "status": true,
  "error_code": 0,
  "data": {
    "out_trade_no": "00000000000000000000000000000001",
    "trade_no": "DEMO_WECHAT_TRADE_NO",
    "pay_type": "IE0026",
    "amount": 254,
    "status": 1,
    "refunded_amount": 0
  }
}
```

:::

## We requested a 203-cent refund. IEPay reported 202.99999999999997

For our first refund test, we placed another NZD 2.50 order and paid NZD 2.54. The [V3 refund endpoint](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) uses SHA256 signing and takes a `multipart/form-data` body with `amount` in whole cents. We sent `250` and immediately got `error_code: 0` and `data.status: 2` (refunded before settlement). About half a minute later, the query showed `data.refunded_amount` of `250`. The buyer got NZD 2.50 back. The four-cent surcharge stayed on the order because we'd asked for exactly 250 cents.

On a later refund we requested 203 cents. When we reconciled it, IEPay reported `202.99999999999997`. Truncating that value to an integer would leave us looking for a missing cent. When reading `data.refunded_amount` from a query, we accept a value within one floating-point spacing (Java's `Math.ulp`) of the nearest whole cent. That lets us read both `202.99999999999997` and `203.00000000000003` as 203 cents. Values such as `202.99` and `203.000001` still fail validation.

`data.refunded_amount` is the **total refunded on the transaction so far**. After submitting a refund, we query the original transaction again. We mark the refund complete when that total equals the amount previously confirmed plus the current request, and stays within the amount paid. If we've already refunded 200 cents and request another 203, we look for 403 cents. The same check applies before settlement (status `2`) and after settlement (status `4`).

::: details V3 refund request and responses

```bash
curl 'https://mypaynz.com/api/v3/refund' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --form 'mid=YOUR_MERCHANT_ID' \
  --form 'out_trade_no=00000000000000000000000000000001' \
  --form 'amount=250' \
  --form 'sign=YOUR_REFUND_SHA256_SIGNATURE' \
  --form 'sign_type=SHA256'
```

Submit response:

```json
{
  "success": true,
  "status": true,
  "error_code": 0,
  "data": {
    "status": 2
  }
}
```

Query excerpt after refund before settlement:

```json
{
  "data": {
    "amount": 254,
    "status": 2,
    "refunded_amount": 250
  }
}
```

:::

During our first test, the order detail screen kept saying “Refund in progress” until we backed out and opened it again. It now polls our backend every five seconds while a refund is pending, so the buyer can stay on the page.

In production, a partial refund requests the portion of the order price we're returning. When we refund the last of the order price, we subtract all previous refunds from the confirmed amount paid and request the balance. That includes any surcharge still to be returned. For a buyer who paid 254 cents and has had no previous refunds, a full refund now requests 254 cents. Once we've reconciled the refund, the order page shows the confirmed amount.
