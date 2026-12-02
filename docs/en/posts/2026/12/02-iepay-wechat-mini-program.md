---
title: Integrating IEPay for WeChat Mini Program Payments
date: 2026-12-02
tags:
  - WeChat Mini Programs
  - Payments
  - New Zealand
description: Use IEPay V2 to start WeChat Mini Program payments and V3 to check and refund them, with a real order that shows how the surcharge and refund add up.
outline: deep
aside: true
---

# Integrating IEPay for WeChat Mini Program Payments

<!-- DESC SEP -->

Use IEPay V2 to start WeChat Mini Program payments and V3 to check and refund them, with a real order that shows how the surcharge and refund add up.

<!-- DESC SEP -->

My WeChat receipt showed NZ\$2.54 for an order of avocados. Back in the Mini Program, the order still said “Awaiting payment.”

I checked the server logs. The payment notification had come in, and IEPay’s status check said the transaction was paid. Then I noticed the two amounts. Our order was for 250 cents. IEPay had charged 254. The amount check failed, so the order stayed where it was.

That was further than I’d got a few days earlier. Back then, I’d tap “Pay with WeChat,” the button would turn grey, and nothing else would happen.

## Getting the WeChat payment screen to open

When I first wrote to IEPay, they found the merchant hadn’t applied to link the Mini Program’s AppID. They submitted the application for us and wrote back when WeChat showed the link was in place. I tried the standard IEPay V3 order endpoint again and still couldn’t get usable payment parameters.

Then I tried `POST https://a.mypaynz.com/wechatApi/mini_pay`. It’s in the V2 section of IEPay’s docs, where the sample success response still says `coming soon`. I switched endpoints and tried again with the same Mini Program and merchant account. This time the payment screen opened. [IEPay Mini Program payment creation](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction)

V2 prepayment uses `application/x-www-form-urlencoded`. We sent `pay_type=IE0026`, the amount in whole cents as `total_fee`, the merchant ID, `out_trade_no`, `appid`, `openid`, and `notify_url`. Our request also included `version=v1`. To sign it, sort the fields by name, join their original values as `key=value&...`, append the API key, and take the MD5 digest. [IEPay signing instructions](https://docs.mypaynz.com/1-rest-api/1-authentication/)

The `appid` in the request has to match both the app linked to IEPay and the Mini Program build you’re testing. Get the buyer’s `openid` by signing them in to that same Mini Program. The app needs to reach your backend, and IEPay needs to reach `notify_url` over the public internet.

The response came back with `code` set to `200`. Inside `data` was `appId`, along with the fields for `wx.requestPayment` (`timeStamp`, `nonceStr`, `package`, `signType`, and `paySign`). The backend checks `appId` and leaves the `prepay_id=` prefix in `package`. [WeChat Mini Program payment parameters](https://pay.wechatpay.cn/doc/v3/merchant/4012791898)

::: details V2 prepayment form and response

The examples use the amounts from the avocado order, with placeholder merchant and transaction IDs, user identifiers, and signatures. Calculate `sign` from your actual request fields and merchant API key.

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

Pass the `signType` and `paySign` from `data` to WeChat when opening the payment screen.

:::

The first time the payment screen opened, I closed it and tapped Pay again. It opened a second time using the parameters we’d saved from the original prepayment request. The backend had checked the original transaction with V3’s `GET /api/v3/query`. That response had no fields for opening the payment screen.

We kept that split. **V2 for prepayment, V3 for status checks and refunds.** When the buyer tries again, the backend checks that the amount matches and the original transaction is still unpaid and unexpired before handing back the saved parameters. We sign the V3 status and refund requests with SHA256. [IEPay V3 transaction API](https://docs.mypaynz.com/1-rest-api/4-transaction/)

## The extra four cents

The merchant’s IEPay rate was 1.5%, and the shop chose to pass the fee on to the buyer. On 250 cents, that comes to 3.75 cents. Four extra cents showed up on the WeChat receipt.

I’m used to scanning a QR code in China and paying the price I was quoted. WeChat Pay charges merchants a fee on transactions, too. As a shopper, I rarely see it itemised. [WeChat Pay’s merchant onboarding guide](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml)

Some New Zealand shops list the extra cost of a payment method as a _payment surcharge_. At the same terminal, tapping a debit card may cost extra, while inserting it and choosing EFTPOS can often avoid the fee. New Zealand’s Commerce Commission recommends offering a surcharge-free option and including any unavoidable online fees in the total price shown up front. [New Zealand Commerce Commission guidance on payments](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/)

Back in the code, `total_fee` still goes out as `250`. IEPay adds the four cents, and our checkout shows the buyer what they’ll pay. I store the order amount and the expected charge separately, then compare the expected charge with `data.amount` from the V3 status check. That gives me 254 to compare with 254.

The code uses decimal arithmetic and rounds to the nearest cent with `HALF_UP`. At 3.75 cents, rounding to the nearest cent and always rounding up both give four cents. This order can’t tell me which rule IEPay uses. A NZ\$2.30 order at 1.5% would give 3.45 cents before rounding, or three cents by the first rule and four by the second. That’s an amount I’d try next time. [Java rounding modes](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/RoundingMode.html#HALF_UP)

IEPay sends WeChat payment notifications as GET requests. The backend verifies the signature, then checks the transaction with IEPay and matches the order reference, payment method, and amount. When the V3 response has `success` and `status` both set to `true` at the top level, the status check succeeded. The payment state is inside `data.status`, where `0` means unpaid and `1` means paid. Once the backend has confirmed and recorded the payment, it replies with plain-text `SUCCESS`. A repeated notification leaves the existing payment record in place. [IEPay callback documentation](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes) · [IEPay transaction query response](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction)

::: details V3 transaction query and response

The GET request puts its parameters in the URL query string. This example shows the response after payment.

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

## How much comes back on a full order refund?

After fixing the amount check, I placed another avocado order at the same price. I paid, then asked for a full order refund. We sent 250 cents as `amount` to V3’s `POST /api/v3/refund` using `multipart/form-data`. About half a minute later, the status check showed `refunded_amount` of 250. The backend marked the order as refunded and returned the items to stock. [IEPay V3 refund API](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction)

::: details V3 refund form and responses

```bash
curl 'https://mypaynz.com/api/v3/refund' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --form 'mid=YOUR_MERCHANT_ID' \
  --form 'out_trade_no=00000000000000000000000000000001' \
  --form 'amount=250' \
  --form 'sign=YOUR_REFUND_SHA256_SIGNATURE' \
  --form 'sign_type=SHA256'
```

The refund submission returned `error_code=0` and `data.status=2`. The excerpt shows the fields we could confirm from the logs.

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

The backend then used the V3 query to confirm the refund by reading `refunded_amount`. This excerpt shows a refund completed before settlement. A refund completed after settlement has `data.status` set to `4`.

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

The Mini Program still said “Refund in progress.” I went back to the order list and reopened the order. Only then did it say “Refunded.” I’ve since made the order page check our own backend every five seconds while it waits.

I paid NZ\$2.54 and got NZ\$2.50 back. The four-cent surcharge stayed on the bill. We’d asked IEPay to refund the order amount, so I’d check with the payment provider before assuming we could also refund the surcharge through that endpoint.

In the backend, I know exactly what “full order refund” means. On my phone, having just paid 2.54, I’d probably expect 2.54 back. I’d put the amount next to the refund button.

“Refund NZ\$2.50. The NZ\$0.04 payment surcharge stays on this order.”
