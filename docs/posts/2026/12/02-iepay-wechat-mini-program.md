---
title: IEPay 微信小程序支付接入指南
date: 2026-12-02
tags:
  - 微信小程序
  - 支付
  - 新西兰
description: 用 IEPay V2 预下单、V3 查单和退款，并用一笔实际订单说明支付附加费怎么算、整单退款退多少。
outline: deep
aside: true
---

# IEPay 微信小程序支付接入指南

<!-- DESC SEP -->

用 IEPay V2 预下单、V3 查单和退款，并用一笔实际订单说明支付附加费怎么算、整单退款退多少。

<!-- DESC SEP -->

微信账单上，牛油果这一单付了 NZ$2.54。回到小程序，订单还写着「待支付」。

我去翻后端日志。付款通知收到了，查单也是已支付。再往右看一眼，本地金额 250 分，渠道金额 254 分。这两个数不相等，订单就没往下走。

能卡在这儿，已经比前几天好一点了。那会儿点「微信支付」，按钮灰下去，收银台连影子都没有。

## 收银台终于弹出来了

第一次写信给 IEPay，他们查到商户还没提交小程序 AppID 的绑定申请，就代我们补交了。等他们回信说微信那边已经绑好，我又试了一遍。用 IEPay 的 V3 通用接口下单，还是没拿到可用的支付参数。

后来换的是另一个入口，V2 的 `POST https://a.mypaynz.com/wechatApi/mini_pay`。它就在 IEPay 文档的 V2 章节里，成功响应示例还留着一句 `coming soon`。同一个小程序、同一个商户，换到这个接口，微信收银台就弹了出来。 [IEPay 小程序预下单文档](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction)

V2 预下单走 `application/x-www-form-urlencoded`。这次用的支付类型是 `IE0026`，`total_fee` 填整数分，还要传商户号、`out_trade_no`、`appid`、`openid` 和 `notify_url`。我们的请求也带了 `version=v1`。签名时按字段名排序，用原始值拼成 `key=value&...`，末尾接上 API 密钥，再算 MD5。 [IEPay 签名说明](https://docs.mypaynz.com/1-rest-api/1-authentication/)

这里的 `appid` 要和 IEPay 绑定的、体验版实际使用的对上，`openid` 也得从这个小程序的登录拿。体验版要能访问自家后端，IEPay 则得能从公网访问 `notify_url`。

实际响应的 `code` 是 `200`。`data` 里有 `appId`，还有给 `wx.requestPayment` 的 `timeStamp`、`nonceStr`、`package`、`signType`、`paySign`。后端先核对 `appId`，`package` 里的 `prepay_id=` 也原样保留。 [微信小程序调起支付文档](https://pay.wechatpay.cn/doc/v3/merchant/4012791898)

::: details V2 预下单的表单和响应

下文示例沿用牛油果订单的金额，商户号、交易号、用户标识和签名都用示例值。发请求时，`sign` 要按实际字段和商户密钥计算。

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

小程序调起支付时，用响应 `data` 里的 `signType` 和 `paySign`。

:::

收银台第一次弹出来，我把它关了，又点了一次支付。第二次也弹了出来，靠的是第一次预下单时存下来的那组参数。后台先用 V3 的 `GET /api/v3/query` 查原交易，响应里没有调起收银台所需的字段。

之后我们就这么用，**V2 预下单，V3 查单和退款**。续付时查原交易，等金额对得上、交易仍未支付，而且还在有效期内，才把保存的参数交给小程序。V3 的查单和退款请求用 SHA256 签名。 [IEPay V3 交易文档](https://docs.mypaynz.com/1-rest-api/4-transaction/)

## 多出来的四分

商户费率是 1.5%，这家店选择让买家承担。算到牛油果那一单，250 分乘以 1.5%，是 3.75 分。微信账单上多了 4 分。

我熟悉的国内扫码付款，通常是说好多少钱，手机上就付多少钱。微信也向商户按交易收服务费，平时买东西很少看到它被单独列出来。 [微信支付商户接入指引](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml)

新西兰有些店会把某种支付方式多出来的成本单列出来，叫 _payment surcharge_。比如同一张借记卡，感应一下可能要加钱，插卡走 EFTPOS 往往能省下这笔费用。当地商业委员会建议商户给买家留一种免附加费的付法，线上如果有一笔怎么付都省不掉的费用，就一开始把它算进总价。 [新西兰商业委员会的支付说明](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/)

回到代码里，`total_fee` 还是填 `250`。IEPay 自己会加那 4 分，结算页负责提前告诉买家实付多少。我把订单本金和预计实扣分开存，用后者去比 V3 查单的 `data.amount`。这笔账该拿 254 和 254 比。

费用在代码里用十进制金额计算，按 `HALF_UP` 取到分。3.75 分四舍五入是 4 分，直接向上取整也是 4 分，这笔单分不出 IEPay 用的是哪一个。换成 NZ$2.30，按 1.5% 算出来是 3.45 分，两种取法就会分别得到 3 分和 4 分。这个金额留到下次试。 [Java 舍入规则](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/RoundingMode.html#HALF_UP)

IEPay 的微信回调用 GET，后端收到后先验签，再查单核对交易号、支付方式和金额。V3 查单响应最外层的 `success` 和 `status` 都是 `true`，只说明查单成功。付款状态得往里读 `data.status`，`0` 是未付，`1` 是已付。确认入账后回一行 `SUCCESS`，同一个通知再来，订单也只更新一次。 [IEPay 回调文档](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes) · [IEPay 查单响应](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction)

::: details V3 查单的请求和响应

查单参数放在 GET 的 URL 查询字符串里。下面是付款成功后的响应示例。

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

## 整单退回来多少

改完金额校验，我又下了一单同样价钱的牛油果。付完，申请整单退款。V3 的 `POST /api/v3/refund` 用 `multipart/form-data` 提交，这次填的退款金额是 250 分。过了几十秒，查单里的 `refunded_amount` 也变成了 250，后台把订单标成已退款，库存退回去。 [IEPay V3 退款文档](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction)

::: details V3 退款的表单和响应

```bash
curl 'https://mypaynz.com/api/v3/refund' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --form 'mid=YOUR_MERCHANT_ID' \
  --form 'out_trade_no=00000000000000000000000000000001' \
  --form 'amount=250' \
  --form 'sign=YOUR_REFUND_SHA256_SIGNATURE' \
  --form 'sign_type=SHA256'
```

退款提交响应里，这次看到的关键信息是 `error_code=0` 和 `data.status=2`。响应示例只摘了日志能确认的字段。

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

项目随后用 V3 查单确认退款，读的是 `refunded_amount`。下面是结算前已退款的查单响应节选。结算后退款完成时，`data.status` 会是 `4`。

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

小程序还停在「退款处理中」。我退回列表再点进来，才看见「已退款」。后来我让详情页在等待时每 5 秒读一次自家后台，省得买家也要出去再进来。

这一单实付 NZ$2.54，退回 NZ$2.50。那 4 分附加费留在了账上。我们发给 IEPay 的退款申请就是订单本金，含费的 254 分能否按同样的方式退回，还得问收单方。

「整单退款」几个字搁在后台，我知道指的是整笔商品款。搁在手机上，我刚付过 2.54，大概也会以为能拿回 2.54。退款按钮旁边，我想还是该写上那行小字。

「退回 NZ$2.50，支付附加费 NZ$0.04 不随本单退回。」
