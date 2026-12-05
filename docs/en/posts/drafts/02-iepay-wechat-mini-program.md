---
title: 'WeChat Mini Program Payments with IEPay: How It Works and Every Trap to Avoid'
date: 2026-12-02
tags:
  - WeChat Mini Programs
  - Payments
  - New Zealand
description: A practical, newcomer-friendly guide to integrating IEPay with WeChat Mini Programs in New Zealand—covering V2/V3 mixing, signing rules, surcharge quotes, floating-point refunds, and preventing double refunds.
outline: deep
aside: true
---

# WeChat Mini Program Payments with IEPay: How It Works and Every Trap to Avoid

<!-- DESC SEP -->

Follow IEPay's V3 docs for a New Zealand WeChat Mini Program and the payment sheet never opens—here is how the full flow actually works, from a 250-cent order that charges 254 cents to a 203-cent refund reported as `202.99999999999997`.

<!-- DESC SEP -->

In mainland China, a business can open a WeChat Pay merchant account directly and settle in RMB. In New Zealand, where prices are in NZD and payouts go to a local bank account, direct mainland accounts are off the table—you go through a local payment provider instead.

[IEPay](https://mypaynz.com/) is a common gateway here. Shoppers pay in RMB inside WeChat at WeChat's live exchange rate, IEPay settles NZD to the merchant, and the Mini Program channel code is `IE0026`.

If this is your first WeChat Mini Program payment integration, one mental model makes everything click: **the Mini Program never charges the card itself**. Your backend first uses the shopper's `openid` (WeChat's per-app user ID, obtained via [`wx.login`](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/login/wx.login.html)) to create a prepayment with IEPay and get back a one-time payment ticket. Your backend sends that ticket to the Mini Program, which calls [`wx.requestPayment`](https://pay.wechatpay.cn/doc/v3/merchant/4012791898) to pop open WeChat's payment sheet.

Put the four parties together and the flow looks like this:

```mermaid
flowchart TD
    MP["WeChat Mini Program<br/>Get openid via wx.login · Open payment sheet"]
    BE["Merchant Backend<br/>Prepay · Verify & query · Refund"]
    IE["IEPay Gateway (NZD Settlement)<br/>V2: a.mypaynz.com (prepay / FX rate)<br/>V3: mypaynz.com (query / refund)"]
    WX["WeChat Pay<br/>Charges CNY · Live currency conversion"]

    MP -->|"1. Checkout & confirm amount"| BE
    BE -->|"2. Prepay / fetch quote"| IE
    IE -.->|"3. Request payment ticket"| WX
    MP -->|"4. Open payment sheet"| WX
    IE -->|"5. Async notify + backend query"| BE
```

The flow itself is straightforward. The painful part is IEPay's split API. **Build everything against V3 as the docs suggest, and WeChat's payment sheet will never appear.** The working setup mixes V2 and V3 across five touchpoints:

| Action             | Version | Endpoint                                   | Request Format                             | Signature                                                                                  |
| ------------------ | ------- | ------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Create prepayment  | V2      | `https://a.mypaynz.com/wechatApi/mini_pay` | `POST` `application/x-www-form-urlencoded` | Sorted `key=value&...` + key, MD5                                                          |
| WeChat FX rate     | V2      | `https://a.mypaynz.com/rate/forex_rate`    | `POST` `application/x-www-form-urlencoded` | Sorted `key=value&...` + key, MD5                                                          |
| Query transaction  | V3      | `https://mypaynz.com/api/v3/query`         | `GET` query string                         | Sorted `key=value&...` + key, SHA256                                                       |
| Refund transaction | V3      | `https://mypaynz.com/api/v3/refund`        | `POST` `multipart/form-data`               | Sorted `key=value&...` + key, SHA256                                                       |
| Async callback     | Shared  | Your `notify_url`                          | `GET` query string                         | Fixed-order concat + MD5 per [callback docs](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes) |

V2 lives on `a.mypaynz.com` and V3 on `mypaynz.com`, and three core endpoints somehow collect form encoding, query strings, `multipart/form-data`, and three different signing rules—building a client feels like mediating between three generations of engineers who never met. Keep each endpoint in its own small method and save yourself the headache.

## Before writing code: verify AppID binding

With our merchant ID and API key ready, we followed the [V3 transaction docs](https://docs.mypaynz.com/1-rest-api/4-transaction/) and called `POST https://mypaynz.com/api/v3/payment`. The gateway deadpanned an `HTTP 500` with `{"message":"Server Error"}`, making a missing config step look like the server was on fire. Querying `/api/v3/query` with the same reference returned error code `107` (`Data not exist.`).

Guessing fields against a bare 500 wastes hours. We emailed IEPay support with our merchant ID, channel `IE0026`, Mini Program AppID, order reference, NZD 2.00 amount, and exact UTC timestamp. Support replied the next morning that nobody had filed the Mini Program AppID binding application with WeChat yet. They submitted it on our behalf and quoted 3 to 5 business days; WeChat finished the binding by the next morning.

Lock down three prerequisites before debugging code:

- **Confirm channel and AppID binding**: Get confirmation from IEPay that `IE0026` is active and your Mini Program AppID is bound on WeChat's side. The `appid` in your request, the AppID registered with IEPay, and the Mini Program build on your phone must match, and `openid` must come from logging into that same Mini Program.
- **Serve public HTTPS `notify_url` and `return_url`**: IEPay needs public HTTPS access to `notify_url`. Even though a Mini Program never redirects to a web page after payment, V2 prepayment still requires a valid `return_url`—a minimal static HTML page under your backend (such as `/api/payment-return.html`) satisfies it.
- **Prefix dev references on a shared merchant ID**: If you don't have a separate sandbox account, dev and prod share one merchant ID. Adding a prefix in development (such as `DR20261203000127P001` vs. `R20261203000127P001`) prevents reference collisions between environments.

## V3 omits payment parameters, plus three protocol quirks

Open the V3 create-transaction doc and you see `openid` and `mini_appid` right in the table, tagged `ONLY required when pay_type is WeChat Mini`. Anyone reading that page starts on V3.

After our AppID binding cleared, we retried `/api/v3/payment` on the NZD 2.00 test order. The 500 disappeared, the order succeeded, and `/api/v3/query` showed an unpaid transaction. **The response still had no `pay_param` for opening WeChat's payment sheet**, and `/api/v3/query` omitted it too. On top of that, we sent `200` cents and the query came back with `203`.

We emailed support with the order reference and both questions. Four hours later came one crisp line:

> You can visit the website https://docs.mypaynz.com/. For technical questions, please refer to this website.

Fair enough—I went back and read the entire site from top to bottom. V3 asks for Mini Program fields without ever mentioning you won't get payment parameters back. The endpoint that actually works sits tucked away under V2 as [WeChat Mini Program Create Transaction](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction) at `POST https://a.mypaynz.com/wechatApi/mini_pay`. Open the details and every language example plus the success response proudly say **`coming soon`**.

Support points you to the docs, the docs point you to the future, and the only way forward is trial and error on a live phone. Testing the contract directly turned up the real rules: `mini_pay` expects form-encoded fields, header `X-Requested-With: XMLHttpRequest`, integer cents in `total_fee`, `pay_type=IE0026`, and `version=v1`. Switch to this endpoint and the WeChat payment sheet opens on the first try.

::: details Tested V2 prepayment request and response

```bash
curl 'https://a.mypaynz.com/wechatApi/mini_pay' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --data-urlencode 'mid=YOUR_MERCHANT_ID' \
  --data-urlencode 'out_trade_no=R20261203000127P001' \
  --data-urlencode 'total_fee=250' \
  --data-urlencode 'pay_type=IE0026' \
  --data-urlencode 'appid=YOUR_MINI_PROGRAM_APPID' \
  --data-urlencode 'openid=BUYER_OPENID' \
  --data-urlencode 'goods=Avocados' \
  --data-urlencode 'goods_detail=Avocado order R20261203000127' \
  --data-urlencode 'notify_url=https://shop.example.com/api/payment/notify' \
  --data-urlencode 'return_url=https://shop.example.com/api/payment-return.html' \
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

Before passing those fields to the Mini Program, verify that `data.appId` matches your Mini Program, keep the `prepay_id=` prefix inside `package`, and return `timeStamp`, `nonceStr`, `package`, `signType`, and `paySign`.

Three more protocol quirks trip people up right after prepayment works:

1. **Three distinct signing rules**: Per [IEPay's authentication docs](https://docs.mypaynz.com/1-rest-api/1-authentication/), outbound V2 and V3 calls sort keys alphabetically, join raw values as `key=value&...`, and append the API key. V2 uses MD5; V3 uses SHA256 and attaches `sign_type=SHA256` **after** hashing. Async `GET` callbacks drop key sorting completely and hash `trade_no + out_trade_no + trade_status + apiKey` in fixed order with MD5.

```java
// Shared by outbound V2 and V3 calls
static String joinSorted(Map<String, String> fields, String apiKey) {
    return new TreeMap<>(fields).entrySet().stream()
            .map(e -> e.getKey() + "=" + e.getValue())
            .collect(Collectors.joining("&")) + apiKey;
}

// V2 (prepay / FX rate): MD5
fields.put("sign", md5Hex(joinSorted(fields, apiKey)));

// V3 (query / refund): SHA256 first, then attach sign_type
fields.put("sign", sha256Hex(joinSorted(fields, apiKey)));
fields.put("sign_type", "SHA256");

// Async GET callback: fixed positional concat + constant-time compare
String expected = md5Hex(tradeNo + outTradeNo + status + apiKey);
boolean valid = MessageDigest.isEqual(
        expected.getBytes(StandardCharsets.US_ASCII),
        sign.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
```

2. **Reply with plain-text `SUCCESS` on callbacks**: Your `GET` callback endpoint must return `SUCCESS` as `text/plain`. If your backend framework wraps every response in `{"code":200,"data":"SUCCESS"}`, exempt the callback route—otherwise IEPay treats the callback as failed and keeps retrying.
3. **`data` turns into an array on V3 errors**: Top-level `success` and `status` must both be `true` for a V3 call to have succeeded, while transaction state sits in `data.status`. On failures like error `107`, `data` shapeshifts from a JSON object into an empty array `[]` or a validation map—classic PHP array serialization leaking straight into the API. Check `success && status` and verify that `data` is an object before mapping it to a trade struct, or JSON parsing will crash before you can read `error_code`.

## Listed at NZD 2.50, charged NZD 2.54: lock the gateway quote first

Remember that NZD 2.00 test order coming back as `203` cents? When we bought NZD 2.50 of avocados on a live device, the WeChat receipt showed NZD 2.54. The callback arrived and the query confirmed payment, yet our order stayed stuck in "Awaiting payment"—our backend had compared the 250-cent product price against the 254 cents IEPay collected.

In mainland China, merchants typically absorb [WeChat Pay's processing fee](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml). In New Zealand, passing payment fees on as a *payment surcharge* is common—tapping a card often costs extra while inserting via EFTPOS is free. New Zealand's [Commerce Commission payment guidance](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/) recommends offering a surcharge-free option and showing unavoidable online fees upfront.

We tried modeling the surcharge at 1.5% rounded to the nearest cent, then rounded up. Both fit 200→203 and 250→254, which shows why you shouldn't hardcode fee math for settlement: a few samples can't guarantee your formula always matches IEPay's backend.

Instead, store **three separate amounts** per payment:

- **Order principal**: Goods plus delivery, sent to V2 `mini_pay` (`total_fee=250`).
- **Gateway quote**: Immediately after V2 prepayment succeeds, call [V3 query](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction) on the unpaid transaction and lock its `data.amount` (`254`).
- **Actual paid amount**: After payment, query again and credit the order only when `data.status` is paid (`1`) or settled (`3`) and `data.amount` matches the locked quote to the cent.

Before creating a transaction, checkout can still estimate the surcharge (1.5% rounded up) and show an indicative RMB total using `POST https://a.mypaynz.com/rate/forex_rate`. That endpoint is rate-limited to 60 calls per hour per IP, so give it a 2-second timeout and a 5-minute cache.

Here is the full payment loop from tap to confirmation:

```mermaid
%%{init: {'sequence': {'width': 110, 'actorMargin': 28, 'boxMargin': 6}}}%%
sequenceDiagram
    participant MP as Mini App
    participant BE as Backend
    participant IE as IEPay
    participant WX as WeChat

    MP->>BE: Pay (with estimate)
    BE->>IE: V2 mini_pay (principal)
    IE-->>BE: Return & cache 5 params
    BE->>IE: V3 query unpaid trade
    IE-->>BE: Lock quote data.amount

    opt Estimate != gateway quote
        BE-->>MP: Return quote, confirm modal
        MP->>BE: Retry with confirmed total
    end

    BE-->>MP: Return 5 WeChat params
    MP->>WX: wx.requestPayment
    WX-->>MP: Done (enter CONFIRMING)

    IE->>BE: GET callback (verify sign)
    BE->>IE: V3 query to confirm paid
    BE-->>IE: Reply plain SUCCESS
    MP->>BE: Short poll order status
    BE-->>MP: Return PAID
```

Two details here save real headaches:

- **When the estimate differs by a cent**: If checkout estimates NZD 19.80 while IEPay quotes NZD 19.79, the backend returns `QUOTE_CHANGED` instead of payment parameters. The Mini Program prompts the shopper to confirm 19.79 before opening WeChat's payment sheet, and post-payment reconciliation accepts only 19.79.
- **When a shopper closes the payment sheet and taps Pay again**: Because V3 query does not return `pay_param`, save the five parameters from the first V2 call. On retry, query the same `out_trade_no`, confirm it is still unpaid and unexpired, and hand back the cached parameters.

Keeping quote confirmation, cancellation handling, and short polling in one Mini Program helper keeps page code clean:

```javascript
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function payWechatOrder(orderNo, expectedAmount) {
  let data = await requestOrderPayment(orderNo, expectedAmount)

  // Ask the buyer to confirm if the gateway quote differs from checkout
  while (data.state === 'QUOTE_CHANGED') {
    const ok = await showConfirmModal(data.paymentQuote)
    if (!ok) return 'UNPAID'
    data = await requestOrderPayment(orderNo, data.paymentQuote.payableAmount)
  }

  if (!data.jsConfig) return data.state
  const { timeStamp, nonceStr, packages, signType, paySign } = data.jsConfig

  return new Promise((resolve, reject) => {
    wx.requestPayment({
      timeStamp,
      nonceStr,
      package: packages,
      signType,
      paySign,
      // Client success only closes the sheet; backend query confirms payment
      success: () => resolve('CONFIRMING'),
      fail: err => {
        if (err.errMsg === 'requestPayment:fail cancel') {
          resolve('UNPAID')
        } else {
          reject(new Error('Unable to start WeChat Pay. Please try again.'))
        }
      },
    })
  })
}

// Backoff poll our backend so the order screen updates quickly
export async function pollPaymentStatus(orderNo) {
  let { data } = await confirmOrderPayment(orderNo)
  for (const delay of [600, 1200, 2400]) {
    if (data.state !== 'UNPAID' && data.state !== 'CONFIRMING') return data.state
    await wait(delay)
    data = (await confirmOrderPayment(orderNo)).data
  }
  return data.state
}
```

::: details Tested V3 query request and response

```bash
curl --get 'https://mypaynz.com/api/v3/query' \
  --header 'Content-Type: application/json' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --data-urlencode 'mid=YOUR_MERCHANT_ID' \
  --data-urlencode 'out_trade_no=R20261203000127P001' \
  --data-urlencode 'sign=YOUR_QUERY_SHA256_SIGNATURE' \
  --data-urlencode 'sign_type=SHA256'
```

```json
{
  "success": true,
  "status": true,
  "error_code": 0,
  "data": {
    "out_trade_no": "R20261203000127P001",
    "trade_no": "DEMO_WECHAT_TRADE_NO",
    "pay_type": "IE0026",
    "amount": 254,
    "status": 1,
    "refunded_amount": 0
  }
}
```

:::

## Refunding 203 cents and getting `202.99999999999997` back

Our first refund test used a NZD 2.50 order (254 cents paid). Calling the [V3 refund endpoint](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) with `amount=250` returned cleanly; half a minute later, `data.refunded_amount` read `250` and the buyer received NZD 2.50. I almost thought we were going home on time.

On a later test we requested a `203`-cent refund, and reconciliation blew up on the spot: IEPay reported `data.refunded_amount` as **`202.99999999999997`**.

"Never store money in binary floating-point" is week-one textbook material for every backend developer. Watching a production payment gateway hand back `202.99999999999997` cents in the wild is quite a sight. Run two multiplications in [IEEE 754](https://en.wikipedia.org/wiki/IEEE_754) binary64 and you can reproduce their backend on your own laptop:

```text
2.50 * 100  =>  250.0
2.03 * 100  =>  202.99999999999997
```

The nastiest part is how selectively this bug hides. `0.50` is $2^{-1}$, exact in binary, so our 250-cent test looked completely healthy; `0.03` repeats forever in binary, so multiplying `2.03` by `100` lands squarely on `202.99999999999997`. Truncating drops a cent, while blind rounding would hide a real shortfall like `202.99`.

Since we can't fix the gateway's arithmetic, we guard against it on our side by accepting a value only within one floating-point spacing of the nearest whole cent—Java's [`Math.ulp`](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#ulp(double)):

```java
static Integer parseRefundedCents(String raw) {
    if (raw == null || !raw.matches("[0-9]{1,9}(?:\\.[0-9]+)?")) return null;
    double reported = Double.parseDouble(raw);
    double nearest = Math.rint(reported);
    return nearest <= 999_999_999
            && Math.abs(reported - nearest) <= Math.ulp(reported)
            ? (int) nearest
            : null;
}
```

Both `202.99999999999997` and `203.00000000000003` resolve to `203`, while `202.99` and `203.000001` are rejected.

### The sharper refund trap: no refund request ID

From a backend that turns whole cents into floating-point dust, the refund API itself is right on brand. Look at the fields accepted by `/api/v3/refund`: `mid`, `out_trade_no`, `amount`, `sign`, `sign_type`. **There is no merchant refund ID.**

If your refund POST times out or drops mid-flight, IEPay may already have executed it. Re-sending the POST—whether via HTTP client retry or a background job—can refund the buyer twice.

Three rules prevent double refunds:

1. **Disable HTTP retries completely** (in OkHttp, set `retryOnConnectionFailure(false)` and mark the body `isOneShot() = true`).
2. **Allow only one in-flight refund per payment** at a time.
3. **Commit "processing" to your database before sending the POST**, then confirm completion by polling the **cumulative** `data.refunded_amount`:

```mermaid
flowchart TD
    A["1. Create local refund (REQUESTED)<br/>Call V3 query to verify baseline"]
    B["2. Mark PROCESSING in DB first<br/>Disable retries, POST refund once"]
    C["3. Poll V3 query on schedule<br/>Parse refunded_amount with 1 ulp"]
    D{"Cumulative ==<br/>prior + request?"}
    S["Refund complete"]
    R["Manual review<br/>Mismatch · rejected · over 15m"]

    A --> B --> C --> D
    D -->|"Yes"| S
    D -->|"Under 15m"| C
    A -.->|"Baseline mismatch"| R
    B -.->|"Rejected"| R
    D -.->|"Timed out"| R
```

If the POST times out, the next scheduled pass sees `PROCESSING` and never posts again—it only queries. Once the cumulative total equals prior confirmed refunds plus the new request (for both pre-settlement status `2` and post-settlement status `4`), mark the refund done. Anything unconfirmed after 15 minutes goes to manual dashboard review.

::: details Tested V3 refund request and responses

```bash
curl 'https://mypaynz.com/api/v3/refund' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --form 'mid=YOUR_MERCHANT_ID' \
  --form 'out_trade_no=R20261203000127P001' \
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

Decide your surcharge policy on refunds early: partial refunds (like an out-of-stock item) refund the item principal; when refunding the final remaining principal or cancelling the whole order, request `actual_paid - already_refunded` so any remaining surcharge goes back too. On the Mini Program order detail screen, poll every 5 seconds while a refund is pending (and clear the timer in `onHide` / `onUnload`) so shoppers see the status flip to "Refunded" without leaving the page.

## Don't restock immediately on cancel, plus a pre-launch checklist

Developers used to domestic WeChat Pay often close an unpaid order and restock inventory the moment a buyer taps Cancel or the timer expires.

With IEPay, once a prepayment has gone out, you have no instant close-order call guaranteeing the WeChat sheet is dead. The shopper may approve payment in the same second they hit Cancel, with the callback still in flight. Restocking immediately risks overselling the moment that callback lands.

Keep **orders** and **payment attempts** in separate tables (one order can produce sequential references like `P001`, `P002`). While any attempt is still open, cancellation or expiry moves the order into "cancelling" while a background job polls V3 query; release stock only after IEPay reports a closed status or returns `107 Data not exist.` at least 20 seconds after creation. If a late callback arrives on an already-closed order, queue an automatic refund for that payment without touching the main order or inventory.

Before opening live checkout, run one small real-money test (such as NZD 2.50, plus a 203-cent refund) on a physical phone against these six checks:

| Check         | Live test                                          | Pass criteria                                              |
| ------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| Payment sheet | Call V2 `mini_pay` and tap Pay on a real phone     | `code: 200`, matching AppID, WeChat sheet opens            |
| Quote drift   | Force a 1-cent gap between estimate and quote      | Modal asks for confirmation before opening WeChat Pay      |
| Dismiss retry | Close the payment sheet and tap Pay again          | Reuses the same `out_trade_no` and cached parameters       |
| Callback      | Pay once, then replay the exact callback URL       | Plain-text `SUCCESS`, gross total settled, duplicate ignored |
| Safe refunds  | Refund 250 cents and 203 cents; simulate a timeout | `202.99999999999997` reconciles; timeout never re-POSTs    |
| Cancel race   | Cancel an unpaid order right after prepayment      | Stock stays held until closed or `107`, then releases once |
