---
title: IEPay 微信小程序支付踩坑与实测
date: 2026-12-02
tags:
  - 微信小程序
  - 支付
  - 新西兰
description: 接入 IEPay 微信小程序支付时，我们用 V2 预下单、用 V3 查单确认付款金额，也遇到了一笔返回 202.99999999999997 分的退款。
outline: deep
aside: true
---

# IEPay 微信小程序支付踩坑与实测

<!-- DESC SEP -->

用 V2 预下单拉起微信收银台后，我们还遇到两笔要靠 V3 查单才能对上的账。一笔订单标价 250 分，买家付了 254 分。另一笔申请退 203 分，IEPay 回了 `202.99999999999997`。

<!-- DESC SEP -->

在新西兰做微信小程序，商品按纽币结算，申请不了国内微信支付直连商户号，只能接当地收单机构。[IEPay](https://mypaynz.com/) 是本地常用的网关，买家在微信里付人民币，商户收纽币，微信小程序对应的渠道码是 `IE0026`。

小程序登录拿到 `openid` 后，后端向 IEPay 预下单，保存微信支付参数，再查这笔交易的应付金额。买家确认金额后，小程序调 [`wx.requestPayment`](https://pay.wechatpay.cn/doc/v3/merchant/4012791898) 拉起收银台。付款后 IEPay 异步回调，后端再查一次，确认实付金额后入账。

卡住人的地方在接口。**照着 IEPay 官方文档全套用 V3，小程序收银台根本弹不出来。** 实测跑通的方案是 **V2 预下单，V3 查单和退款**：

| 用途         | 版本 | 接口地址                                   | 方法与格式                                    | 签名                                                                                 |
| ------------ | ---- | ------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| 小程序预下单 | V2   | `https://a.mypaynz.com/wechatApi/mini_pay` | `POST` `application/x-www-form-urlencoded`    | MD5                                                                                  |
| 查单         | V3   | `https://mypaynz.com/api/v3/query`         | `GET` 查询参数                                | SHA256                                                                               |
| 退款         | V3   | `https://mypaynz.com/api/v3/refund`        | `POST` `multipart/form-data`                  | SHA256                                                                               |
| 异步回调     | 通用 | 自定义 `notify_url`                        | `GET` 查询参数                                | 按 [回调文档](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes) 验签 |

V2 和 V3 连域名都不一样，预下单走 `a.mypaynz.com`，查单和退款走 `mypaynz.com`。三个接口凑齐了三种提交格式和两种签名算法，写封装的时候别混用。

## 没绑 AppID，V3 只甩一个 HTTP 500

拿到商户号和密钥后，我们照着 [V3 交易文档](https://docs.mypaynz.com/1-rest-api/4-transaction/) 拼好请求去调 `POST https://mypaynz.com/api/v3/payment`。网关直接回一个 `HTTP 500`，响应体里只有 `{"message":"Server Error"}`。拿着同一个订单号去查 `/api/v3/query`，返回错误码 `107`，提示 `Data not exist.`。

对着一个 500 猜参数纯属浪费时间。我们把商户号、渠道码 `IE0026`、小程序 AppID、商户订单号、金额 NZD 2.00 和精确到秒的 UTC 复现时间整理好发给了 IEPay。客服第二天查出原因：商户此前压根没提交过小程序 AppID 的微信绑定申请。他们代交后说要等 3 到 5 个工作日，实际次日上午微信侧就绑好了。

写代码联调前，先让 IEPay 确认 `IE0026` 已开通、小程序 AppID 已在微信侧完成绑定。发起请求传的 `appid`、向 IEPay 报备的 `appid` 和测试版小程序本身必须一致，`openid` 也得从这个小程序登录获取；体验版要能调通自家后端，`notify_url` 要能让 IEPay 从公网访问到。

## V3 预下单不返支付参数，能用的 V2 写着 coming soon

打开 V3 预下单文档，请求参数表里明明白白列着 `openid` 和 `mini_appid`，旁边写着 `ONLY required when pay_type is WeChat Mini`。正常人读到这里，都会直接拿 V3 下单。

AppID 绑完后，我们拿那笔 NZD 2.00 的测试单重调 `/api/v3/payment`。500 消失了，接口返回下单成功，调 `/api/v3/query` 也能看到这笔状态为 `Unpay` 的交易。但**响应里没有拉起微信收银台所需的 `pay_param`**，查单接口同样不返回。没有支付参数，小程序收银台照样弹不出来。另外，提交的 `amount` 是 200 分，查单却变成了 203 分。

我们把单号、复现时间和两个具体问题发给了客服：多出来的 3 分是不是附加费，对账该核对哪个字段；已经生成的未支付订单怎么拿到 `pay_param` 让买家继续付款。

四个多小时后，收到这样的回复：

> You can visit the website https://docs.mypaynz.com/. For technical questions, please refer to this website.

顺着链接把整站文档又翻了一遍。V3 章节压根没提小程序下单拿不到支付参数，真正管用的接口藏在 V2 章节的 [WeChat Mini Program Create Transaction](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction)，地址是 `POST https://a.mypaynz.com/wechatApi/mini_pay`。点进去看详情，各语言代码示例和成功响应示例全写着 `coming soon`。

| 时间             | 方向       | 内容                                                                                             |
| ---------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| 11 月 30 日 17:31 | 我方       | 附齐商户信息、单号、NZD 2.00 金额与 UTC 时间，反馈 `/api/v3/payment` 报 500、查单报 107          |
| 12 月 1 日 10:05 | IEPay 客服 | 查出未提交小程序 AppID 绑定申请，已代交微信，预计 3 到 5 个工作日                                |
| 12 月 2 日 10:30 | IEPay 客服 | 通知微信后台显示绑定完成                                                                         |
| 12 月 2 日 11:41 | 我方       | 复测后单据落库但缺 `pay_param`，金额从 200 分变 203 分，追问对账字段与续付参数获取方式           |
| 12 月 2 日 16:00 | IEPay 客服 | 甩来 `https://docs.mypaynz.com/`，称技术问题请看文档                                             |
| 12 月 2 日 17:56 | 我方       | 自行测通 V2 预下单配 V3 查单与退款，完成一笔支付和原路退款，回信结束                             |

文档留了空白，只能自己把请求试出来。`POST https://a.mypaynz.com/wechatApi/mini_pay` 走 `application/x-www-form-urlencoded`，请求头带 `X-Requested-With: XMLHttpRequest`。表单字段包括 `mid`、`out_trade_no`、按整数分计价的 `total_fee`、`pay_type=IE0026`、`appid`、`openid`、`goods`、`goods_detail`、`notify_url`、`return_url`、`expired` 和 `version=v1`。签名按 [IEPay 签名说明](https://docs.mypaynz.com/1-rest-api/1-authentication/) 把字段按字母排序，用原始值拼成 `key=value&...`，末尾直接拼上 API 密钥算 MD5。

成功响应的 `code` 是 `200`，`data` 里给出 `appId` 以及 `wx.requestPayment` 需要的 `timeStamp`、`nonceStr`、`package`、`signType`、`paySign`。后端先核对 `appId` 是否与自家小程序一致，保留 `package` 里的 `prepay_id=` 前缀，把五个参数交给小程序。同一个商户、同一个小程序，换到这个接口后，微信收银台当场就弹了出来。

::: details V2 预下单实测请求与响应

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

测试时我们专门关掉收银台，再点一次支付。V3 查单没有返回微信支付参数，所以后端要保存第一次 V2 预下单拿到的 `data`。续付时查同一个 `out_trade_no`，确认交易仍未支付、金额与首次查到的报价一致，再检查本地支付单是否过期。通过后就能复用原来的参数。

## 先查 IEPay 报价，再拉起微信支付

邮件里那笔 200 分的测试单，IEPay 查单返回 `data.amount=203`。当时交易还是 `Unpay`，203 分是买家接下来要付的金额。后来我们真的买了一单 NZD 2.50 的牛油果，微信账单显示实付 NZD 2.54。回调到了，查单也显示已付，我们的订单却还停在「待支付」。后端拿商品本金 250 分去比对渠道实付 254 分，把这笔款拦了下来。

国内扫码支付通常是标价多少付多少，[微信支付向商户收取的服务费](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml)大多由商家自己吞掉。新西兰很多店会把特定渠道的成本直接加给买家，叫 _payment surcharge_，比如线下感应刷卡要加钱，插卡走 EFTPOS 就能免掉。[新西兰商业委员会的支付说明](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/) 建议商户保留一种免附加费的付法，如果线上有避不开的手续费，提前算进总价展示出来。

我们最早按 1.5% 算手续费，四舍五入到分，后来又试过向上取整。这两种算法都能解释前面两笔金额，靠它们推不出 IEPay 的计费规则。上线版本把 1.5% 向上取整留给结算页做预估，应付和实付都向 IEPay 查。

**付款前查应付。** 以牛油果订单为例，V2 预下单仍传商品本金 `total_fee=250`。拿到微信支付参数后，后端马上用同一个商户交易号调 [V3 查单接口](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction)。核对交易号和渠道后，读取未付交易的 `data.amount`，把 254 分保存为这笔支付单的报价。如果买家刚确认的金额和渠道报价不同，小程序先展示新金额，等买家重新确认后再拉起收银台。

**付款后查实付。** 收到 IEPay 的 `GET` 回调后，后端先验签，再查单。最外层的 `success: true` 和 `status: true` 表示查单成功，交易状态在 `data.status` 里。后端核对商户交易号 `out_trade_no`、支付渠道 `pay_type` 和渠道流水号 `trade_no`。状态为已支付（`1`）或已结算（`3`），且 `data.amount` 与已保存的报价逐分相符，才把 254 分记为实付，给回调回复纯文本 `SUCCESS`。重复回调也只入账一次。

我们用一笔模拟交易做回归测试：本金 NZD 19.50，页面估算 NZD 19.80，渠道报价 NZD 19.79。买家确认 19.79 后才能继续付款。如果付款后查到 19.80，即便它正好等于最初的估算，也过不了金额校验。

::: details V3 查单请求与响应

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

## 申请退 203 分，IEPay 回了 202.99999999999997

第一次测退款，我们又下了一笔 NZD 2.50 的订单，实付 NZD 2.54。[V3 退款接口](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) 沿用 SHA256 签名，请求体换成 `multipart/form-data`，`amount` 按整数分传。我们传了 `250`，提交响应立刻回 `error_code: 0` 和 `data.status: 2`（结算前退款）。几十秒后再查，`data.refunded_amount` 是 `250`，买家也收到了 NZD 2.50。4 分附加费留了下来，因为这次申请的就是 250 分。

后来申请另一笔 203 分的退款，核对时看到 IEPay 返回 `202.99999999999997`。直接截成整数就只剩 202 分，足额退款也对不上账。我们读取查单里的 `data.refunded_amount` 时，允许它与最近的整数分相差一个浮点间距（Java 的 `Math.ulp`）。这样 `202.99999999999997` 和 `203.00000000000003` 都能认作 203 分，`202.99` 和 `203.000001` 仍然过不了校验。

`data.refunded_amount` 是**这笔交易累计已退的金额**。后台提交退款后会再查原交易，等累计值等于「此前已确认退款 + 本次申请」，并确认没有超过实付，才把本次退款记为完成。例如此前已退 200 分，这次申请退 203 分，要等累计值到 403 分。结算前退款的状态是 `2`，结算后退款是 `4`，两者都要核对金额。

::: details V3 退款请求与响应

```bash
curl 'https://mypaynz.com/api/v3/refund' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --form 'mid=YOUR_MERCHANT_ID' \
  --form 'out_trade_no=00000000000000000000000000000001' \
  --form 'amount=250' \
  --form 'sign=YOUR_REFUND_SHA256_SIGNATURE' \
  --form 'sign_type=SHA256'
```

提交响应：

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

结算前退款完成的查单节选：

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

第一次测试时，小程序一直显示「退款处理中」，退出详情页再点进来才看到「已退款」。后来改成每 5 秒向自家后台查一次进度，买家留在详情页就能等到结果。

上线后，部分退款按本次要退的本金申请。退清剩余本金时，后台用「已确认实付 − 此前实际已退」算出要向 IEPay 申请的金额，剩余附加费也算在里面。拿开头那笔实付 254 分的订单来说，如果此前没有退款，今天点整单退款，后台会申请 254 分。退款完成后，订单页展示查单核对过的实际退款金额。
