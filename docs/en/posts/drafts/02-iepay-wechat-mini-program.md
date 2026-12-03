---
title: 'WeChat Mini Program Payments with IEPay: What Actually Works'
date: 2026-12-02
tags:
  - WeChat Mini Programs
  - Payments
  - New Zealand
description: Tested notes on integrating New Zealand gateway IEPay for WeChat Mini Program payments, bypassing V3 prepayment in favor of V2 prepayment paired with V3 query and refund.
outline: deep
aside: true
---

# WeChat Mini Program Payments with IEPay: What Actually Works

<!-- DESC SEP -->

Tested notes on integrating New Zealand gateway IEPay for WeChat Mini Program payments, bypassing V3 prepayment in favor of V2 prepayment paired with V3 query and refund.

<!-- DESC SEP -->

When a WeChat Mini Program settles in NZD for a New Zealand business, you cannot sign up for a domestic mainland China WeChat Pay merchant account directly and have to go through a local acquirer. [IEPay](https://mypaynz.com/) is a common local gateway: buyers pay in RMB inside WeChat, merchants settle in NZD, and WeChat Mini Program payments use payment type `IE0026`.

The flow itself is standard. The Mini Program signs the user in to fetch an `openid` and passes it to your backend. Your backend calls IEPay to create a prepayment and returns WeChat payment parameters so the client can open the payment sheet via [`wx.requestPayment`](https://pay.wechatpay.cn/doc/v3/merchant/4012791898). Once paid, IEPay sends an async callback to your backend, and your backend queries IEPay to verify the transaction.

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

To let buyers retry unpaid orders, persist `data` in your own database on the first prepayment call. We tested closing the payment sheet and tapping Pay again; because `/api/v3/query` never returns payment parameters, retries depend on what you saved. When a buyer retries, call V3 query first to verify the amount, unpaid status, and expiry, then hand back the saved parameters.

## New Zealand payment surcharges break naive amount checks

Once the payment sheet opens, the 200-vs-203 discrepancy shows up immediately.

In mainland China, scanning a WeChat QR code usually charges the quoted price while merchants absorb [WeChat Pay's processing fee](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml). In New Zealand, passing channel fees on to shoppers as a _payment surcharge_ is routine—tapping a debit card often costs extra while inserting it via EFTPOS avoids the fee. New Zealand's [Commerce Commission guidance on payments](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/) recommends offering a surcharge-free option and folding unavoidable online fees into the upfront total.

This merchant's IEPay rate is 1.5%, passed on to the buyer. On the NZD 2.00 test order from our email, 1.5% adds 3 cents, giving `data.amount: 203`. On a live NZD 2.50 avocado order, 250 cents × 1.5% equals 3.75 cents, and WeChat charged NZD 2.54. Both the callback and V3 query confirmed payment, yet the order stayed stuck in "Awaiting payment" because our backend compared the local 250-cent principal against the gateway's 254 cents.

Keep sending the order principal `250` in V2 `total_fee`. IEPay adds the surcharge itself, and your checkout screen discloses the expected total upfront. Store the order principal and expected charge separately. When the `GET` callback arrives, verify the signature, call the [V3 query endpoint](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction) to match `out_trade_no`, `pay_type`, and `data.amount` against the expected charge, update the order idempotently, and respond with plain-text `SUCCESS`.

Top-level `success: true` and `status: true` in the V3 query response only mean the lookup succeeded; actual payment state lives in `data.status`, where `0` is unpaid and `1` is paid. Our backend computes the surcharge in decimal arithmetic with Java's [`RoundingMode.HALF_UP`](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/RoundingMode.html#HALF_UP). At 3.75 cents, half-up and ceiling both yield 4 cents; testing a NZD 2.30 order, where 1.5% is 3.45 cents, will show which rule IEPay actually applies.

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

## V3 refunds switch to multipart/form-data, and skip the surcharge

After fixing amount matching, we placed another NZD 2.50 order charged at NZD 2.54 to test refunds.

The [V3 refund endpoint](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) `POST https://mypaynz.com/api/v3/refund` keeps SHA256 signing but switches the body to `multipart/form-data`. Sending `amount=250` immediately returned `error_code: 0` and `data.status: 2`. Half a minute later, V3 query reported `refunded_amount: 250`, and our backend marked the order refunded and restored stock. Refunds completed after settlement return `data.status: 4`.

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

Because settlement takes tens of seconds, the Mini Program order detail screen stayed stuck on "Refund in progress" until we backed out to the list and reopened it. Polling our own backend every 5 seconds while waiting fixed that.

On that order, the buyer paid NZD 2.54, we refunded the 250-cent principal, and NZD 2.50 went back—leaving the 4-cent surcharge behind. We have not tested whether sending `254` refunds the surcharge as well. Showing the exact refund amount and stating that the payment surcharge is non-refundable beats slapping "Full refund" on a button and surprising buyers with 4 missing cents.
