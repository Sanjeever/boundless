---
title: IEPay 微信小程序支付踩坑与实测
date: 2026-12-02
tags:
  - 微信小程序
  - 支付
  - 新西兰
description: 对接新西兰收单网关 IEPay 微信小程序支付的实测记录，避开不返支付参数的 V3 预下单，改用 V2 预下单配合 V3 查单和退款。
outline: deep
aside: true
---

# IEPay 微信小程序支付踩坑与实测

<!-- DESC SEP -->

对接新西兰收单网关 IEPay 微信小程序支付的实测记录，避开不返支付参数的 V3 预下单，改用 V2 预下单配合 V3 查单和退款。

<!-- DESC SEP -->

在新西兰做微信小程序，商品按纽币结算，申请不了国内微信支付直连商户号，只能接当地收单机构。[IEPay](https://mypaynz.com/) 是本地常用的网关，买家在微信里付人民币，商户收纽币，微信小程序对应的渠道码是 `IE0026`。

流程本身很常规：小程序登录拿到 `openid` 传给自家后端，后端向 IEPay 预下单换回微信支付参数，前端拿去调 [`wx.requestPayment`](https://pay.wechatpay.cn/doc/v3/merchant/4012791898) 拉起收银台；付款后 IEPay 异步回调自家后端，后端再查单确认入账。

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
| 12 月 2 日 17:56 | 我方       | 自行测通 V2 预下单配 V3 查单与退款，跑完真实支付与整单退款，回信结束                             |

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

未支付订单要支持续付，后端得自己把这组参数存下来。测试时我们专门关掉收银台再点一次支付，由于 `/api/v3/query` 不返支付参数，续付全靠第一次预下单时入库的 `data`。买家再次点击支付时，先调 V3 查单确认金额对得上、订单仍未付且在有效期内，再把存好的参数发回小程序。

## 新西兰的支付附加费会把对账卡死

收银台弹出来后，紧接着就碰上前面 200 分变 203 分的问题。

国内扫码支付通常是标价多少付多少，[微信支付向商户收取的服务费](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml)大多由商家自己吞掉。新西兰很多店会把特定渠道的成本直接加给买家，叫 _payment surcharge_，比如线下感应刷卡要加钱，插卡走 EFTPOS 就能免掉。[新西兰商业委员会的支付说明](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/) 建议商户保留一种免附加费的付法，如果线上有避不开的手续费，提前算进总价展示出来。

这家商户的 IEPay 费率是 1.5%，配置由买家承担。邮件里那笔 NZD 2.00 测试单按 1.5% 刚好加 3 分，查单 `data.amount` 就是 `203`。后来实测完整支付，下了一笔 NZD 2.50 的牛油果订单，250 分乘以 1.5% 得出 3.75 分，微信账单实扣 NZD 2.54。回调到了，查单也是已支付，订单却停在「待支付」。代码拿本地商品本金 `250` 去比对渠道返回的 `254`，金额校验直接把单拦了下来。

预下单时 `total_fee` 仍然传商品本金 `250`，IEPay 自己会在渠道侧加收附加费，前端结算页负责提前告诉买家预计实付多少。自家订单表把商品本金和预计实扣分开存。收到 IEPay 的 `GET` 回调后，先验签，再主动调 [V3 查单接口](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction) 核对 `out_trade_no`、`pay_type` 和 `data.amount`，拿预计实扣金额去比对 `data.amount`，幂等入账后回一行纯文本 `SUCCESS`。

V3 查单响应最外层的 `success: true` 和 `status: true` 只表示查单请求本身成功，付款状态要读 `data.status`，`0` 是未付，`1` 是已付。附加费计算我们在后端用十进制配合 Java 的 [`RoundingMode.HALF_UP`](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/RoundingMode.html#HALF_UP) 取到分。对 3.75 分来说，四舍五入和向上取整都是 4 分，想分辨 IEPay 实际用哪一种，拿 NZD 2.30 这类算出 3.45 分的订单测一笔就清楚了。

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

## V3 退款换了表单格式，附加费也不会自动退

改完金额校验后，我们又下了一笔 NZD 2.50、实付 NZD 2.54 的订单测试退款。

[V3 退款接口](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) `POST https://mypaynz.com/api/v3/refund` 沿用 SHA256 签名，但请求体换成了 `multipart/form-data`。传入商品本金 `250` 分，提交响应立刻回 `error_code: 0` 和 `data.status: 2`。过了几十秒，V3 查单里的 `refunded_amount` 变成 `250`，后台据此把订单标成已退款并回补库存。如果退款发生在结算之后，`data.status` 会是 `4`。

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

退款要等几十秒才完成，小程序详情页如果不轮询，界面就会一直停在「退款处理中」，退出去再点进来才能看到「已退款」。我们后来改成等待期间每 5 秒轮询一次自家后台。

最后是退款金额口径。这笔单实付 NZD 2.54，按商品本金申请退回 `250` 分，买家到手 NZD 2.50，4 分附加费留在了账上。至于把含费的 `254` 直接传给退款接口能不能把附加费一起退掉，我们没测过。退款页不如直接写明实际退回金额，标清附加费不退，省得买家对着「整单退款」发现少了 4 分钱。
