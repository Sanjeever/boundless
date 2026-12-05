---
title: How IEPay Runs on Bugs and Still Collects WeChat Mini Program Payments
date: 2026-12-02
tags:
  - WeChat Mini Programs
  - Payments
  - New Zealand
description: Through a live WeChat Mini Program integration in New Zealand, here is how cross-border acquiring works and why a gateway that refunds 203 cents as 202.99999999999997 still stays afloat.
outline: deep
aside: true
---

# How IEPay Runs on Bugs and Still Collects WeChat Mini Program Payments

<!-- DESC SEP -->

Through a live WeChat Mini Program integration with [IEPay](https://mypaynz.com/) in New Zealand, here is how cross-border acquiring works and why a gateway that refunds 203 cents as `202.99999999999997` still stays afloat.

<!-- DESC SEP -->

Request a `203`-cent refund from [IEPay](https://mypaynz.com/), poll its query endpoint half a minute later, and the cumulative refunded amount comes back as **`202.99999999999997`**. Open its [V3 refund documentation](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction), and the `amount` parameter is listed as `int(10)`, unit: cent.

That was just one corner of what we ran into while building a WeChat Mini Program for a farm shop in New Zealand. In the same set of docs, the V3 create-transaction endpoint asks for your Mini Program's `openid`, succeeds, and omits the parameters needed to open WeChat's payment sheet. The V2 endpoint that actually works has five language tabs and a success response section that all say `//coming soon`. The refund endpoint takes no refund ID. The transaction status enum runs from `0` to `4` without a single value for "closed."

Yet IEPay processes live payments for New Zealand merchants every day, and our avocado orders now run end-to-end through it, including reconciliation and multiple partial refunds. A payment gateway is supposed to absorb external uncertainty on the merchant's behalf. How does a system seemingly built on bugs keep turning without losing track of the money? Follow a cross-border order from opening the payment sheet to issuing a refund, and the answer comes into view piece by piece.

## Mini Programs Never Touch Money, and Cross-Border Adds FX

In mainland China, a business can open a WeChat Pay merchant account directly: shoppers pay in RMB, and the merchant settles in RMB. Move the shop to New Zealand, price goods in New Zealand dollars (NZD), and settle payouts to a local company bank account, and a direct mainland merchant account is off the table. You route through a local acquirer instead. Shoppers still pay RMB inside WeChat at WeChat's live exchange rate, and IEPay settles NZD to the merchant. In IEPay, the channel code for WeChat Mini Programs is `IE0026`.

Domestic or cross-border, every WeChat Mini Program payment follows one security boundary: **the Mini Program frontend never charges the buyer directly**. Frontend code runs on the shopper's phone, where any merchant secret or client-chosen price would be exposed. Every payment therefore takes two steps. First, the Mini Program calls [`wx.login`](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/login/wx.login.html) to obtain the buyer's per-app identifier (`openid`) and sends it with the order number to your backend; your backend sends `openid` and the order amount to the gateway to create a prepayment and receives a one-time payment ticket. Second, your backend hands that ticket to the Mini Program, which calls [`wx.requestPayment`](https://developers.weixin.qq.com/miniprogram/dev/api/payment/wx.requestPayment.html) to bring up WeChat's native payment sheet.

Put the four parties on one diagram and the division of labor is clear.

```mermaid
flowchart TD
    MP["WeChat Mini Program<br/>wx.login for openid · Open payment sheet"]
    BE["Merchant Backend<br/>Prepay · Verify & query · Refund"]
    IE["IEPay Gateway (NZD Settlement)<br/>V2 a.mypaynz.com · V3 mypaynz.com"]
    WX["WeChat Pay<br/>Charges CNY · Live FX conversion"]

    MP -->|"1. Submit order & confirm total"| BE
    BE -->|"2. Prepay & fetch quote"| IE
    IE -.->|"3. Exchange for prepay_id"| WX
    MP -->|"4. Pay via wx.requestPayment"| WX
    IE -->|"5. GET callback + active backend query"| BE
```

By job description, the gateway in the middle owes the merchant five things: creating a transaction with usable payment credentials, quoting a deterministic payable total, notifying the merchant reliably after payment, executing safe refunds, and closing unpaid orders.

On IEPay, those five jobs sit split across two domains and two API generations. Build everything against V3 as the docs imply, and WeChat's payment sheet never opens. The working integration mixes V2 and V3 across five touchpoints, collecting three request encodings, three signing rules, and three different ways of saying "success." Standard V2 endpoints return the string `"is_success": "TRUE"`, Mini Program prepayment returns the number `"code": 200`, and V3 endpoints require two booleans, `"success": true` and `"status": true`, at the same time.

| Action             | Version | Endpoint                                   | Request Format                             | Signature                                                                                                    |
| ------------------ | ------- | ------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Create prepayment  | V2      | `https://a.mypaynz.com/wechatApi/mini_pay` | `POST` `application/x-www-form-urlencoded` | Sorted `key=value&...` + key, MD5                                                                            |
| WeChat FX rate     | V2      | `https://a.mypaynz.com/rate/forex_rate`    | `POST` `application/x-www-form-urlencoded` | Sorted `key=value&...` + key, MD5                                                                            |
| Query transaction  | V3      | `https://mypaynz.com/api/v3/query`         | `GET` query string                         | Sorted `key=value&...` (excluding `sign_type`) + key, SHA256                                                 |
| Refund transaction | V3      | `https://mypaynz.com/api/v3/refund`        | `POST` `multipart/form-data`               | Sorted `key=value&...` (excluding `sign_type`) + key, SHA256                                                 |
| Async callback     | Shared  | Your `notify_url`                          | `GET` query string                         | Fixed-order concat + MD5 per [callback docs](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes) |

Trying to fit all five into one generic request builder creates more trouble than it saves. Giving each endpoint its own small method stays much cleaner.

## V3 Forgets the Ticket, and V2 Says Coming Soon

Before any application code runs, WeChat enforces an upstream check: the acquiring merchant ID must be bound to your Mini Program's `AppID`, preventing another merchant account from initiating charges under your app's identity.

When our merchant ID and API key arrived, we followed the [V3 transaction docs](https://docs.mypaynz.com/1-rest-api/4-transaction/) and called `POST https://mypaynz.com/api/v3/payment` on an NZD 2.00 test order. The gateway returned `HTTP 500` with `{"message":"Server Error"}`. Querying `/api/v3/query` for the same reference returned error `107` (`Data not exist.`).

An unconfigured account ought to return a `4xx` error explaining what is missing; a bare `500` invites hours of pointless payload guessing. Instead of guessing, we emailed IEPay support with our merchant ID, channel `IE0026`, Mini Program `AppID`, order reference, NZD 2.00 amount, and exact UTC timestamp. Support found the next morning that nobody had submitted the WeChat `AppID` binding request yet. They filed it on our behalf and quoted 3 to 5 business days; WeChat completed the binding the following morning. Confirming that binding upfront, exposing `notify_url` over public HTTPS, and prefixing dev references when dev and prod share one merchant ID (such as `DR...P001` vs. `R...P001`) saves days of blind debugging.

Open the V3 create-transaction page and you will find `openid` and `mini_appid` right in the parameter table, marked `ONLY required when paytype is wechat mini`. Anyone reading that table naturally builds against V3.

Once our `AppID` binding cleared, we retried `/api/v3/payment`. The `500` vanished, order creation succeeded, and `/api/v3/query` showed an unpaid transaction with `status: 0` (`Unpay`). Yet the response lacked any parameters for opening WeChat's payment sheet, and `/api/v3/query` omitted them too. Stranger still, we had sent `200` cents, and `data.amount` came back as `203`.

We sent the order reference and both questions to support. Four hours later came a one-line reply:

> You can visit the website https://docs.mypaynz.com/. For technical questions, please refer to this website.

So I read the entire documentation site from top to bottom.

The V3 page asks for Mini Program fields without ever mentioning that no payment ticket comes back. The endpoint that actually issues one sits back in V2 under [WeChat mini Program Create Transaction](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction), at `POST https://a.mypaynz.com/wechatApi/mini_pay`. Click through the Curl, PHP, Golang, JavaScript, and Java example tabs, then scroll to the success response: every single block reads `//coming soon`. The page footer says `Last Updated: 5/24/2022`.

Re-reading the V3 page with fresh eyes explained a lot. Under request basics for creating a transaction, line 2 specifies `Parameter method: Form URL-Encoded`, line 3 says `Set Content-Type: 'Content-Type: application/json;X-Requested-With=XMLHttpRequest'` (stuffing a separate HTTP header into `Content-Type` behind a semicolon), and the `curl` snippet right below sends `multipart/form-data` via `--form`. Further down, `GET /api/v3/query` copies all three lines onto a bodyless `GET` request, while the English heading above its example still carries two untranslated Chinese characters: `## Create transaction  类似`. Submit a duplicate order number and the error payload reports `"success": false, "status": false, "error_code": 0`.

Thankfully, the parameter table on `mini_pay` was real. Tested on a physical phone, posting form-encoded fields to `mini_pay` returned `"code": 200` with the exact five fields `wx.requestPayment` expects. Same merchant ID, same Mini Program, and WeChat's payment sheet popped open on the first try.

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

That `"signType": "MD5"` in the response gives away what sits underneath. Direct WeChat Pay moved Mini Program payment signatures to asymmetric RSA back in API v3; MD5 belongs to legacy WeChat Pay API v2. IEPay's upstream pipe to WeChat runs on that older v2 channel. A newer V3 wrapper was later built around query and refund, while Mini Program prepayment stayed behind on V2.

Before forwarding `timeStamp`, `nonceStr`, `package` (keeping its `prepay_id=` prefix), `signType`, and `paySign` to the Mini Program, your backend should check that `data.appId` matches your own app and **persist all five fields in the database**. If a buyer dismisses the payment sheet and taps Pay again on the order screen, V3 query cannot give those parameters back. On retry, query V3 for the same `out_trade_no`, verify it is still unpaid (`status: 0`) and locally unexpired, and hand back the saved parameters.

Calling V2 and V3 side by side surfaces two more traps in signing and JSON parsing.

First is `sign_type`. [IEPay's authentication guide](https://docs.mypaynz.com/1-rest-api/1-authentication/) states that a pre-signed string consists of "all parameters except the sign parameter" sorted alphabetically as raw `key=value&...` with the API key appended at the end. V2 follows that rule with MD5. V3 query and refund add a required `sign_type=SHA256` parameter. Follow the guide literally and include `sign_type` in the SHA256 input, and V3 immediately rejects the call with `104 The signature is not matched.`. You have to hash the business fields first and attach both `sign` and `sign_type=SHA256` afterward. For good measure, the V3 table types that 64-character hex SHA256 signature as `string(32)`.

Second is the shapeshifting `data` field. When a V3 query or refund succeeds, `data` is a JSON object. When it fails with `104` (bad signature) or `107` (not found), `data` turns into an empty JSON array `[]`; when a required field is missing, it becomes `{"mid": ["The mid field is required."]}`. Anyone who has worked in PHP recognizes the fingerprint right away: PHP uses a single `array` type for both lists and dictionaries, so `json_encode` serializes an empty associative array as `[]`, and `"The mid field is required."` is the stock message from Laravel's validator. In a statically typed language like Java, check `success && status` and confirm `data` is a JSON object before mapping it to a trade class, or deserialization will blow up before you ever read `error_code`.

::: details Signing implementations across V2, V3, and async callbacks

```java
// Shared by outbound V2 and V3 calls: sort raw key=value pairs, append API key
static String joinSorted(Map<String, String> fields, String apiKey) {
    return new TreeMap<>(fields).entrySet().stream()
            .map(e -> e.getKey() + "=" + e.getValue())
            .collect(Collectors.joining("&")) + apiKey;
}

// V2 (prepay / FX rate): MD5
fields.put("sign", md5Hex(joinSorted(fields, apiKey)));

// V3 (query / refund): hash SHA256 first, then attach sign_type (signing it triggers error 104)
fields.put("sign", sha256Hex(joinSorted(fields, apiKey)));
fields.put("sign_type", "SHA256");

// Async GET callback: no sorting, no keys, fixed positional concat + MD5
String expected = md5Hex(tradeNo + outTradeNo + status + apiKey);
boolean valid = MessageDigest.isEqual(
        expected.getBytes(StandardCharsets.US_ASCII),
        sign.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
```

:::

## Listed at 250 Cents, Charged 254 Cents

Earlier, our 200-cent test order came back from query as `203` cents. Once the payment sheet worked, we bought NZD 2.50 of avocados with real money. WeChat's receipt showed NZD 2.54 charged, the async callback landed, and V3 query reported the trade paid, yet our shop order stayed stuck in "Awaiting payment." Our backend had compared the 250-cent product price against the 254 cents IEPay collected and refused to settle the order.

In mainland China, shoppers pay the sticker price while merchants absorb [WeChat Pay's processing fee](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml). In New Zealand retail, passing channel costs on to the buyer as a _payment surcharge_ is routine: tapping a contactless card often adds a percentage fee, while inserting the card over local EFTPOS is free. New Zealand's [Commerce Commission payment guidance](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/) requires surcharges not to exceed the merchant's actual cost of acceptance and asks online sellers to disclose unavoidable fees upfront.

This merchant's IEPay fee was 1.5%, configured to be borne by the buyer. Adding 1.5% turns 200 cents into 203 cents; on 250 cents, 1.5% is 3.75 cents, which became 254 cents. We tested both half-up rounding and ceiling rounding, and both formulas produced `200 → 203` and `250 → 254`. The fact that both matched those two samples was proof enough not to hardcode local fee math for reconciliation: hit a boundary like `3.45` cents, or let the gateway tweak a rate in its dashboard, and a hardcoded formula will drift by a cent and strand paid orders again.

Whenever an external payment channel adjusts the final charge, the clean pattern is to store **three separate amounts** per payment:

- **Order principal** (`250` cents): goods plus delivery, sent to V2 `mini_pay` as `total_fee`.
- **Gateway quote** (`254` cents): right after V2 prepayment succeeds, hold the payment parameters back, call [V3 query](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction) on the unpaid `out_trade_no`, and lock its `data.amount` in the database.
- **Actual paid amount** (`254` cents): after payment, query again and settle the order once `data.status` is paid (`1`) or settled (`3`) and `data.amount` matches the locked quote to the cent.

Checkout can still estimate the surcharge at 1.5% rounded up before placing the order, and if you want to show an indicative RMB figure alongside NZD, you can call the [exchange rate endpoint](https://docs.mypaynz.com/1-rest-api/2-rate/) at `POST https://a.mypaynz.com/rate/forex_rate` (limited to 60 requests per hour per IP, so give it a 2-second timeout and a 5-minute cache). Whenever the checkout estimate differs from the locked gateway quote by even a cent (in our regression test, NZD 19.50 principal estimated at 19.80 vs. 19.79 quoted by IEPay), the backend returns `QUOTE_CHANGED` so the Mini Program prompts the buyer to confirm `19.79` before releasing the payment sheet parameters.

```mermaid
%%{init: {'sequence': {'width': 110, 'actorMargin': 28, 'boxMargin': 6}}}%%
sequenceDiagram
    participant MP as Mini Program
    participant BE as Backend
    participant IE as IEPay
    participant WX as WeChat Pay

    MP->>BE: Request payment (with checkout estimate)
    BE->>IE: V2 mini_pay (principal 250)
    IE-->>BE: Return & persist 5 WeChat params
    BE->>IE: V3 query unpaid trade
    IE-->>BE: Return data.amount (lock quote 254)

    opt Estimate != gateway quote
        BE-->>MP: Return QUOTE_CHANGED + new quote
        MP->>BE: Buyer confirms modal & retries
    end

    BE-->>MP: Send 5 WeChat params
    MP->>WX: wx.requestPayment
    WX-->>MP: Sheet closes (enter CONFIRMING)

    IE->>BE: GET callback (doorbell only)
    BE->>IE: V3 query to verify status & 254 cents
    BE-->>IE: Plain-text SUCCESS
    MP->>BE: Short poll order status
    BE-->>MP: Return PAID
```

## A Three-Field Callback Is Only a Doorbell

Once the buyer enters their PIN in WeChat, the `success` callback on `wx.requestPayment` only tells the Mini Program that the payment sheet closed cleanly. A dropped connection right after payment can skip `success`, and client state alone can never authorize fulfillment. Settlement waits for server-side confirmation.

Modern payment webhooks (such as direct WeChat Pay v3 or Stripe) send a signed POST body carrying the paid amount, currency, payment timestamp, and event ID, with a timestamped signature covering the entire payload.

Turn to IEPay's [callback docs for WeChat and Alipay](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes). IEPay sends a `GET` request, drops alphabetical key sorting, and hashes three fields plus your API key in fixed order:

```text
md5(trade_no + out_trade_no + trade_status + apiKey)
```

Look at what is missing: **there is no amount, and there is no timestamp**. Full `GET` query strings land in reverse-proxy access logs by default, and any captured callback URL stays validly signed forever. The surrounding docs add their own entertainment. At the bottom of the V2 page, a reference PHP snippet concatenates `trade_no=` twice and `trade_status=SUCCESS` twice on the same line before finishing with `"&sign=". $pay_type."&sign=". $sign`. Over on the dedicated callback page, Union Secure asks your server to reply with JSON `{"success":true,"error_code":0,}` (trailing comma included), whereas WeChat and Alipay require plain-text `SUCCESS`.

Treat that `GET` callback strictly as a doorbell and the risk disappears. Verify the MD5 in constant time (`MessageDigest.isEqual`) to confirm IEPay rang, then immediately call `/api/v3/query` to pull the real record, checking `out_trade_no`, `IE0026`, `trade_no`, status, and `data.amount` against your locked quote while deduplicating by `trade_no`.

Make sure the callback route explicitly produces `text/plain` `SUCCESS`, bypassing any global `{"code":200,"data":"SUCCESS"}` response wrapper in your web framework. Per IEPay's callback rules, if WeChat's channel does not see plain `SUCCESS`, it retries at `0s, 15s, 15s, 30s, 3m, 30m, 1h` and then gives up permanently. A background reconciliation job on your backend covers the gap if a network blip drops all seven retries, while the Mini Program polls your backend at `600ms, 1200ms, 2400ms` right after the sheet closes so the screen flips to "Paid" without delay.

::: details Tested V3 query request, response, and Mini Program helper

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

```javascript
export async function payWechatOrder(orderNo, expectedAmount) {
  let data = await requestOrderPayment(orderNo, expectedAmount)

  while (data.state === 'QUOTE_CHANGED') {
    const ok = await showConfirmModal(data.paymentQuote)
    if (!ok) return 'UNPAID'
    data = await requestOrderPayment(orderNo, data.paymentQuote.payableAmount)
  }

  if (!data.jsConfig) return data.state
  // Backend Java DTO renames WeChat's `package` field to `packages` to avoid the Java keyword
  const { timeStamp, nonceStr, packages, signType, paySign } = data.jsConfig

  return new Promise((resolve, reject) => {
    wx.requestPayment({
      timeStamp,
      nonceStr,
      package: packages,
      signType,
      paySign,
      success: () => resolve('CONFIRMING'),
      fail: err =>
        err.errMsg === 'requestPayment:fail cancel'
          ? resolve('UNPAID')
          : reject(new Error('Unable to start WeChat Pay. Please try again.')),
    })
  })
}
```

:::

## 202.99999999999997 Cents and the Missing Refund ID

With checkout working, we moved on to refunds. Our first test refunded `amount=250` (the item principal, leaving the 4-cent surcharge) on our 254-cent order via the [V3 refund endpoint](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction), which switches request encoding yet again to `multipart/form-data`. Submission returned `data.status: 2` (refunded before settlement); half a minute later, V3 query reported `data.refunded_amount` as a clean `250`, and the RMB landed back in WeChat.

On the next test we requested a `203`-cent refund, and reconciliation threw an error on the spot: IEPay's query endpoint reported `data.refunded_amount` as **`202.99999999999997`**. When we later tested multiple partial refunds against a single transaction, split refunds worked, and the cumulative total came back with the same kind of fractional tail.

Never storing money in binary floating-point is week-one material in backend engineering: financial ledgers stick to integer cents or exact decimal types (`BigDecimal` in Java, `DECIMAL` in SQL). Since IEPay's refund input is already integer cents, getting 14 decimal places back on `refunded_amount` points to one likely culprit: somewhere inside the gateway, amounts are converted into dollar-denominated [IEEE 754](https://en.wikipedia.org/wiki/IEEE_754) binary64 floats (`double`) and multiplied back by `100` on output:

```text
2.50 * 100  =>  250.0
2.03 * 100  =>  202.99999999999997
```

What makes this bug insidious is how selectively it hides. Because `0.50` equals $2^{-1}$, binary floating-point represents it exactly, so our 250-cent test looked spotless. By contrast, `0.03` is a repeating fraction in binary; `2.03` stored in a `double` sits ever so slightly below the true value, and multiplying by `100` lands squarely on `202.99999999999997`.

Parsing that field as an integer crashes, truncating drops a cent to `202`, and blind rounding waves through genuine 1-cent shortfalls such as `202.99`. We bounded our parser with Java's [`Math.ulp`](<https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#ulp(double)>), accepting a value only when it lies within 1 unit in the last place (ULP) of the nearest whole cent:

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

Checking `(c / 100.0) * 100.0` across every cent from `0` to `100,000,000` shows a maximum error of exactly `1 ulp`, which is why the comparison uses `<=`. Both `202.99999999999997` and `203.00000000000003` resolve cleanly to `203`, while `202.99` and `203.000001` are rejected. If repeated partial refunds on the same order ever accumulate more than `1 ulp` of float drift inside IEPay, the parser returns `null` and hands the record to manual dashboard review rather than guessing on the ledger's behalf.

Floating-point dust stalls reconciliation; what `/api/v3/refund` leaves out of its request parameters can lose real money.

Every network call faces an ambiguous failure mode: your server sends a refund `POST`, the gateway executes it, and the response times out on the way back. To make retries safe, payment APIs use an **idempotency key**. Direct WeChat Pay requires a merchant refund number [`out_refund_no`](https://pay.wechatpay.cn/doc/v3/merchant/4012791862), guaranteeing that repeated requests carrying the same `out_refund_no` execute at most one refund; Stripe deduplicates retries via an [`Idempotency-Key`](https://docs.stripe.com/api/idempotent_requests) header.

Now look at the full parameter list for IEPay's `/api/v3/refund`: `mid`, `out_trade_no`, `amount`, `sign`, `sign_type`. There is no refund ID, even though a single `out_trade_no` supports multiple partial refunds. If a 100-cent refund times out mid-flight and an HTTP client or background job sends the `POST` a second time, IEPay has no way to tell a retry apart from a brand-new 100-cent partial refund, and the buyer gets refunded twice. As one more naming flourish, the refund response calls the total `refunded`, while the query response renames the exact same number `refunded_amount`.

Without a server-side idempotency key, you have to forbid retries on your end and infer completion from the **cumulative refunded total**:

```mermaid
flowchart TD
    A["1. Create local refund (REQUESTED)<br/>Call V3 query to verify baseline"]
    B["2. Commit PROCESSING in DB first<br/>Disable HTTP retries, POST refund once"]
    C["3. Poll V3 query on schedule<br/>Parse cumulative refunded_amount with 1 ulp"]
    D{"Cumulative ==<br/>prior + request?"}
    S["Refund complete"]
    R["Manual dashboard review<br/>Mismatch · rejected · over 15m"]

    A --> B --> C --> D
    D -->|"Yes"| S
    D -->|"Under 15m"| C
    A -.->|"Baseline mismatch"| R
    B -.->|"Rejected"| R
    D -.->|"Timed out"| R
```

Allow only one in-flight refund per payment, commit `PROCESSING` to the database before touching the network, and configure OkHttp with `retryOnConnectionFailure(false)` plus a one-shot request body (`isOneShot`). If the connection drops, the next scheduled pass sees `PROCESSING`, never re-sends the `POST`, and purely polls `/api/v3/query`. Once `data.refunded_amount` reaches prior confirmed refunds plus the current request (under pre-settlement status `2` or post-settlement status `4`), mark it complete; after 15 minutes without a match, escalate to manual review in IEPay's merchant portal. For surcharges, partial out-of-stock refunds return item principal, while full cancellations or final remaining refunds request `actual_paid - already_refunded` so the remaining surcharge goes back too.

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

Query excerpt after refund completion:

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

## Cancellations and Stock Holds Without a Close-Order API

Developers used to direct WeChat Pay typically call WeChat's close-order endpoint when a shopper taps Cancel or the countdown expires, then immediately return reserved inventory to the shelf.

Read IEPay's documentation end to end and you will find no close-order endpoint, nor any "closed" value in its V3 status enum (`0` Unpay, `1` Paid, `2` Refunded before settle, `3` Settled, `4` Refunded after settled). Once a prepayment has gone out, your backend cannot instantly kill a WeChat payment sheet that may still be open on the buyer's phone. If the buyer approves fingerprint payment in the exact second they tap Cancel or the timer hits zero, the callback is still in flight; restocking that last box of avocados right away risks selling it to someone else a second before the money lands.

We separated **shop orders** from **channel payment attempts** into two tables so one order can issue sequential attempts (`P001`, `P002`). Whenever an order still has an unresolved payment attempt, cancellation or timeout moves the order into "cancelling" without releasing inventory. If prepayment never registered on the gateway in the first place (`107 Data not exist.` at least 20 seconds after creation), the attempt closes safely and stock returns; attempts still sitting unpaid after 15 minutes move to an admin review queue to verify non-payment before closing. And if a late payment notification ever arrives after an order has already closed, the system isolates that stray receipt and queues an automatic refund without reopening the order or touching stock.

::: details Pre-launch live phone checklist

Before opening live checkout, running one small real-money pass (such as NZD 2.50, plus a 203-cent refund) on a physical phone against these six checks catches the sharp edges early:

| Check                   | Live phone action                             | Pass criteria                                                 |
| ----------------------- | --------------------------------------------- | ------------------------------------------------------------- |
| Open payment sheet      | Call V2 `mini_pay` and tap Pay                | Returns `code: 200`, matching `appId`, WeChat sheet opens     |
| Quote drift             | Force a 1-cent gap between estimate and quote | Modal asks buyer to confirm new total before releasing params |
| Dismiss & retry         | Close the payment sheet, then tap Pay again   | Queries unpaid status first, reuses `out_trade_no` & 5 params |
| Callback replay         | Pay once, then replay the exact callback URL  | Queries V3, settles gross total, replies plain `SUCCESS` once |
| Float & partial refunds | Run partial refunds and a 203-cent refund     | `202.99999999999997` resolves to 203, timeouts never re-POST  |
| Cancel race             | Cancel an unpaid order right after prepayment | Enters cancelling with stock held; late payment auto-refunds  |

:::

## Why a System Built on Bugs Still Runs

After wiring all of this up, I kept coming back to the question at the start. Code samples that say `//coming soon`, signing docs that contradict the live verifier, callbacks that omit the amount, refunds without a refund ID, query totals like `202.99999999999997`: why doesn't a gateway like this scramble its books every afternoon?

In fairness, it is easy to see how the system grew into its current shape. As a regional acquirer serving local New Zealand businesses, IEPay built V2 years ago on top of WeChat's older API, onboarded live merchants who depended on it, and couldn't break existing integrations. Later came an effort to wrap things in a cleaner V3 API, with limited engineering bandwidth; Mini Program prepayment never made the jump, `//coming soon` went into the docs as a placeholder, and there it stayed for years.

What keeps the whole contraption running day after day are four cushions underneath it.

First, the layer actually moving money is WeChat Pay. As `"signType": "MD5"` revealed, debiting the buyer's wallet, converting RMB at live rates, and preventing double charges inside the payment sheet are all enforced by WeChat's own transaction core. IEPay handles cross-border merchant onboarding, request forwarding, and NZD settlement. The money itself isn't balancing on those copy-pasted doc snippets.

Second, everyday prices mostly dodge the floating-point trap. Whole dollars and `.50` fractions are exact in binary, which is why our first `250`-cent refund looked completely healthy. Only repeating binary fractions like `.03` expose the tail, so a shop selling round-priced items can run for months without ever tripping an integer check.

Third, local retail volume leaves room for human reconciliation. Brick-and-mortar shops and neighborhood group-buys in New Zealand aren't absorbing thousands of orders per second. When an occasional callback drops or a refund hangs, a staff member logs into the merchant portal, checks the ledger, and resolves it by hand. Human attention absorbs the ambiguity left in the protocol.

Fourth, merchant code quietly supplies the missing pieces. Looking at our Mini Program repository between November 27 and December 4, payments and refunds alone took 40 commits and 2,468 lines of Java under the `payment` package, plus two admin review queues for ambiguous payments and refunds. What ought to have been a thin HTTP client grew, on our side of the wire, into a very careful state machine.
