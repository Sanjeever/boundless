---
title: 新西兰微信小程序接入 IEPay 支付：从原理到避坑
date: 2026-12-02
tags:
  - 微信小程序
  - 支付
  - 新西兰
description: 面向初次接入者的 IEPay 微信小程序支付实战指南，讲清跨境收单流程、V2 与 V3 混用、签名差异、手续费锁报价、浮点尾差和防重退做法。
outline: deep
aside: true
---

# 新西兰微信小程序接入 IEPay 支付：从原理到避坑

<!-- DESC SEP -->

在新西兰给微信小程序接 [IEPay](https://mypaynz.com/) 支付，照着 V3 文档写根本弹不出收银台；顺着一笔标价 250 分却实付 254 分的订单，和一笔退回 `202.99999999999997` 分的退款，把整套跨境支付从原理到坑点讲透。

<!-- DESC SEP -->

在中国内地做微信小程序，商家可以直接申请微信支付商户号，收的是人民币。但如果你的生意在新西兰、商品按纽币（NZD）标价、货款要进新西兰公司账户，就申请不了内地直连商户号，只能通过当地支付服务商中转。

[IEPay](https://mypaynz.com/) 是新西兰常见的选择：买家在微信里照常付人民币，微信按实时汇率换算，IEPay 再把纽币结算给商户。微信小程序在 IEPay 里的通道编号是 `IE0026`。

如果你此前没接过微信小程序支付，先记住一条核心规则：**小程序本身不能直接扣钱**。每次付款都分两步走——先由你的后端服务器拿着用户的微信身份编号 `openid`（通过 [`wx.login`](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/login/wx.login.html) 获取）向 IEPay 预下单，换回一张一次性的「付款凭证」；后端把凭证交给小程序，小程序再调用 [`wx.requestPayment`](https://pay.wechatpay.cn/doc/v3/merchant/4012791898) 弹出微信收银台。

把四个参与方画出来，整条链路长这样：

```mermaid
flowchart TD
    MP["微信小程序<br/>登录拿 openid · 弹出收银台"]
    BE["商户后端<br/>预下单 · 验签查单 · 退款"]
    IE["IEPay 网关（纽币结算）<br/>V2：a.mypaynz.com（预下单 / 汇率）<br/>V3：mypaynz.com（查单 / 退款）"]
    WX["微信支付<br/>买家付人民币 · 实时换汇"]

    MP -->|"1. 下单与确认金额"| BE
    BE -->|"2. 预下单 / 查报价"| IE
    IE -.->|"3. 换取付款凭证"| WX
    MP -->|"4. 唤起收银台付款"| WX
    IE -->|"5. 付款回调 + 后端回查"| BE
```

流程本身不复杂，真正让人反复踩坑的，是 IEPay 接口本身的割裂。**照着官方文档全套写 V3，微信收银台永远弹不出来。** 实测跑通的方案必须混用 V2 和 V3，一共会碰到五个入口：

| 用途         | 版本 | 接口地址                                   | 请求格式                                   | 签名方式                                                                                   |
| ------------ | ---- | ------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| 小程序预下单 | V2   | `https://a.mypaynz.com/wechatApi/mini_pay` | `POST` `application/x-www-form-urlencoded` | 按键名排序 + 密钥，MD5                                                                     |
| 微信参考汇率 | V2   | `https://a.mypaynz.com/rate/forex_rate`    | `POST` `application/x-www-form-urlencoded` | 按键名排序 + 密钥，MD5                                                                     |
| 查单         | V3   | `https://mypaynz.com/api/v3/query`         | `GET` 查询参数                             | 按键名排序 + 密钥，SHA256                                                                  |
| 退款         | V3   | `https://mypaynz.com/api/v3/refund`        | `POST` `multipart/form-data`               | 按键名排序 + 密钥，SHA256                                                                  |
| 付款异步回调 | 通用 | 商户自建 `notify_url`                      | `GET` 查询参数                             | 按 [回调文档](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes) 固定顺序拼串 MD5 |

V2 走 `a.mypaynz.com`，V3 走 `mypaynz.com`，三个核心交易接口凑齐了表单、查询串和 `multipart` 三种编码，再加上三套签名规则——写个客户端像在帮同一家公司不同年代的后端打圆场。最省心的做法是按接口各自封装，别指望用一套通用拼装器包打天下。

## 写代码之前：先确认 AppID 已绑定

拿到商户号和 API 密钥后，我们照着 [V3 交易文档](https://docs.mypaynz.com/1-rest-api/4-transaction/) 调了 `POST https://mypaynz.com/api/v3/payment`。网关面无表情地回了一个 `HTTP 500`，正文只有一行 `{"message":"Server Error"}`，把“配置还没办好”演得像服务器着火了一样。拿着同一个订单号去查 `/api/v3/query`，返回错误码 `107`（`Data not exist.`）。

对着一个空洞的 500 猜参数纯属浪费时间。我们把商户号、通道码 `IE0026`、小程序 AppID、商户订单号、测试金额 NZD 2.00 和精确到秒的 UTC 时间发给 IEPay。客服第二天查出原因：这个商户号此前压根没向微信提交过小程序 AppID 绑定申请。他们代交后说要等 3 到 5 个工作日，实际次日上午微信侧就绑好了。

动手联调前，先把三件事确认到位：

- **确认通道与绑定**：让 IEPay 明确确认 `IE0026` 已开通、小程序 AppID 已在微信侧绑好。请求里传的 `appid`、向 IEPay 报备的 `appid`、手机上跑的体验版小程序必须三者一致，`openid` 也得从这个小程序登录换出来。
- **备好公网 HTTPS 回调与占位回跳页**：`notify_url` 必须能让 IEPay 从公网访问。小程序付完款不会跳转网页，但 V2 预下单表单仍要求传一个合法的 `return_url`，在后端放一个极简静态页（例如 `/api/payment-return.html`）即可。
- **共用商户号时隔离测试单号**：没有独立测试商户号时，开发环境和正式环境往往共用同一个商户号。给开发环境的商户交易号加上前缀（例如测试单叫 `DR20261203000127P001`，正式单叫 `R20261203000127P001`），就能避免两套环境撞单。

## V3 不返支付参数，以及三个协议细节

打开 V3 预下单文档，请求参数表里清清楚楚写着 `openid` 和 `mini_appid`，旁边标着 `ONLY required when pay_type is WeChat Mini`。任何人读到这里都会直接用 V3。

AppID 绑完后，我们拿那笔 NZD 2.00 的测试单重调 `/api/v3/payment`。500 消失了，网关返回下单成功，调 `/api/v3/query` 也能看到这笔待支付交易。可**响应里没有拉起微信收银台需要的 `pay_param`**，查单接口同样不给。更奇怪的是，我们传的金额是 200 分，查单却变成了 203 分。

我们把单号、复现时间和这两个具体问题整理好发给客服。四个多小时后，收到一行言简意赅的回复：

> You can visit the website https://docs.mypaynz.com/. For technical questions, please refer to this website.

问客服让你看文档，那我就老老实实回去把整站文档从头翻到尾。V3 章节对小程序拿不到支付参数只字未提；真正管用的接口藏在 V2 章节的 [WeChat Mini Program Create Transaction](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction)，地址是 `POST https://a.mypaynz.com/wechatApi/mini_pay`。满怀期待点开详情，各语言代码示例和成功响应示例整整齐齐写着两个词：**`coming soon`**。

客服把你指回文档，文档把你打发给未来，至于什么时候能 come，全看你自己抓包试得有多快。只能自己拿真机把字段一个个试出来：`mini_pay` 用表单格式提交，请求头带 `X-Requested-With: XMLHttpRequest`，金额字段换成了整数分的 `total_fee`，固定传 `pay_type=IE0026` 和 `version=v1`。切到这个接口后，微信收银台当场就弹了出来。

::: details V2 预下单实测请求与响应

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

把参数交给小程序前，先核对 `data.appId` 是否与自家小程序一致，保留 `package` 里的 `prepay_id=` 前缀，再把 `timeStamp`、`nonceStr`、`package`、`signType`、`paySign` 五个字段下发给前端。

跑通预下单后，还有三个协议细节很容易绊脚：

1. **三套签名规则各不相同**：按 [IEPay 签名说明](https://docs.mypaynz.com/1-rest-api/1-authentication/)，V2 和 V3 主动请求都按键名排序拼成 `key=value&...` 再末尾直接拼密钥，区别是 V2 算 MD5，V3 算 SHA256 且算完后才附带 `sign_type=SHA256`。到了 `GET` 异步回调，规则变成按固定顺序直接拼接 `trade_no + out_trade_no + trade_status + apiKey` 算 MD5，不再按键名排序。

```java
// V2 与 V3 共用：按键名排序拼接原始值，末尾直接拼密钥
static String joinSorted(Map<String, String> fields, String apiKey) {
    return new TreeMap<>(fields).entrySet().stream()
            .map(e -> e.getKey() + "=" + e.getValue())
            .collect(Collectors.joining("&")) + apiKey;
}

// V2（预下单 / 汇率）：MD5
fields.put("sign", md5Hex(joinSorted(fields, apiKey)));

// V3（查单 / 退款）：先算 SHA256，再附带 sign_type
fields.put("sign", sha256Hex(joinSorted(fields, apiKey)));
fields.put("sign_type", "SHA256");

// 异步 GET 回调验签：固定顺序直拼，用常量时间比较防侧信道
String expected = md5Hex(tradeNo + outTradeNo + status + apiKey);
boolean valid = MessageDigest.isEqual(
        expected.getBytes(StandardCharsets.US_ASCII),
        sign.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
```

2. **回调必须回纯文本 `SUCCESS`**：接收 `GET` 回调的接口要返回 `text/plain` 格式的纯文本 `SUCCESS`。如果后端框架默认把所有接口返回值包成 `{"code":200,"data":"SUCCESS"}`，记得把回调接口排除在外，否则 IEPay 会认为回调失败并反复重推。
3. **V3 错误响应里的 `data` 会变成数组**：查单和退款响应外层有 `success` 与 `status` 两个布尔值，两者都为 `true` 才算成功，交易状态在 `data.status` 里。出错时（比如 `107` 找不到交易），`data` 会从 JSON 对象摇身一变成空数组 `[]` 或报错字典，透着一股熟悉的 PHP 数组一把梭气息。解析响应时先判断 `success && status` 且 `data` 是对象再去读交易字段，别直接反序列化成固定结构，否则拿不到错误码。

## 标价 2.50 纽币，买家付了 2.54：先查报价再付款

前面那笔 NZD 2.00 的测试单查出来 `data.amount = 203`。后来我们真金白银买了一单 NZD 2.50 的牛油果，微信账单显示实付 NZD 2.54。回调到了，查单也显示已付，订单却一直卡在「待支付」——后端拿商品标价 250 分去核对渠道实付 254 分，把入账直接拦了下来。

在国内扫码支付，商家一般自己承担[微信支付手续费](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml)。新西兰很多商家则会把通道费用加给买家，叫做 *payment surcharge*，比如线下刷卡闪付要加钱，插卡走 EFTPOS 就免手续费。[新西兰商业委员会的支付指引](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/)建议商户尽量提供免附加费方式，线上有避不开的手续费则提前算进总价展示。

我们试过按 1.5% 四舍五入，也试过向上取整。两种算法都能凑出 200→203 和 250→254，却说明一件事：单靠几笔测试，猜不准 IEPay 后台会不会改费率或取整方式。

稳妥的办法是不再自己算死应付金额，把一笔支付的**三个金额**分开记：

- **商品本金**：商品加运费的标价，用来调 V2 `mini_pay`（`total_fee=250`）。
- **网关报价**：V2 预下单刚成功，立刻调 [V3 查单](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction)，把未付交易返回的 `data.amount`（`254`）存下来锁死。
- **实际付款**：付款后再查一次单，确认交易状态为已支付（`1`）或已结算（`3`），且实付金额与网关报价逐分相等，才正式入账。

结算页下单前仍可用 1.5% 向上取整给买家做含费预估；如果想顺便展示估算人民币金额，可以调 `POST https://a.mypaynz.com/rate/forex_rate` 取微信参考汇率。该接口按 IP 每小时限 60 次，给它加个 2 秒短超时和 5 分钟本地缓存，就不会触发限流或拖慢结算页。

完整的一次支付流程走下来很清晰：

```mermaid
%%{init: {'sequence': {'width': 110, 'actorMargin': 28, 'boxMargin': 6}}}%%
sequenceDiagram
    participant MP as 小程序
    participant BE as 后端
    participant IE as IEPay
    participant WX as 微信

    MP->>BE: 发起支付（带估算金额）
    BE->>IE: V2 预下单（传本金）
    IE-->>BE: 返回 5 项参数并缓存
    BE->>IE: V3 查单拿含费报价
    IE-->>BE: 返回并锁定 data.amount

    opt 估算金额 != 网关报价
        BE-->>MP: 返回新报价，弹窗确认
        MP->>BE: 确认后再次请求
    end

    BE-->>MP: 下发 5 项支付参数
    MP->>WX: wx.requestPayment
    WX-->>MP: 完成付款（进入确认中）

    IE->>BE: GET 回调（验签）
    BE->>IE: V3 查单核对实付
    BE-->>IE: 纯文本回 SUCCESS
    MP->>BE: 短轮询确认结果
    BE-->>MP: 返回已支付
```

图里有两个新手极易漏掉的点：

- **估算和真实报价差 1 分怎么办**：如果页面估算 NZD 19.80，网关查单报价 NZD 19.79，后端不直接吐支付参数，先返回 `QUOTE_CHANGED` 让小程序弹窗请买家确认 19.79，确认后再拉起收银台。后续回调查单也只认 19.79，即使回了 19.80 依然拦住。
- **买家关掉收银台再点支付怎么办**：V3 查单不返回 `pay_param`，所以第一次 V2 预下单拿到的五项参数一定要存进数据库。续付时查同一个交易号，确认仍未付款且没过期，直接把存好的参数发回小程序即可。

小程序侧把报价确认、收银台取消和支付后短轮询封装在一起：

```javascript
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function payWechatOrder(orderNo, expectedAmount) {
  let data = await requestOrderPayment(orderNo, expectedAmount)

  // 网关报价与页面估算不一致时，先让买家确认新金额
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
      // 客户端 success 只说明收银台关闭，最终入账以服务端查单为准
      success: () => resolve('CONFIRMING'),
      fail: err => {
        if (err.errMsg === 'requestPayment:fail cancel') {
          resolve('UNPAID')
        } else {
          reject(new Error('暂时无法发起微信支付，请重试'))
        }
      },
    })
  })
}

// 支付后退避轮询自家后端，尽快刷新页面状态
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

::: details V3 查单实测请求与响应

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

## 退 203 分回来 `202.99999999999997`：浮点尾差与防重退

第一次测退款，我们买了一笔 NZD 2.50 的订单，实付 254 分。调 [V3 退款接口](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) 传 `amount=250`，几十秒后查单，`data.refunded_amount` 是干净的 `250`，买家如数收到 NZD 2.50。我差点以为这回终于能准点下班了。

第二次换了一笔订单，申请退 `203` 分。回查结果时校验当场炸穿：IEPay 返回的 `data.refunded_amount` 居然是 **`202.99999999999997`**。

“别用二进制浮点数算钱”大概是后端开发第一周就被按着头背诵的常识，没想到能在一家正经支付网关的生产接口里亲眼撞见活化石。在计算机通用的 [IEEE 754](https://en.wikipedia.org/wiki/IEEE_754) 双精度浮点下，打开任意终端算两个乘法，就能复现这套精妙的后端实现：

```text
2.50 * 100  =>  250.0
2.03 * 100  =>  202.99999999999997
```

最坏的地方在于这个 bug 还会挑数字藏着：`0.50` 刚好等于 $2^{-1}$，二进制能精确表示，所以第一笔 250 分演得像什么事都没有；`0.03` 在二进制里是无限循环小数，`2.03` 存成浮点再乘以 `100` 就会精准掉到 `202.99999999999997`。如果直接截断小数，203 分就莫名其妙少了 1 分；如果直接四舍五入，又会把真正少退了钱的 `202.99` 放过去。

既然指望不上网关改代码，只能在自己这边兜底：只放行「离最近整数分不超过一个浮点最小间距」的值。Java 里现成的工具是 [`Math.ulp`](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#ulp(double))：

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

这样 `202.99999999999997` 和 `203.00000000000003` 都会被认作 `203` 分，而 `202.99` 和 `203.000001` 依然过不了校验。

### 更危险的坑：退款接口没有退款单号

连整数分都能算成浮点数的后端，退款接口的设计自然也没让人失望。看一眼 V3 退款接口的入参：`mid`、`out_trade_no`、`amount`、`sign`、`sign_type`。**里面压根没有你生成的退款单号。**

这意味着，万一发完退款 POST 后遇到网络超时或断连，IEPay 可能已经受理了退款，只是响应没传回来。此时无论 HTTP 客户端自动重试，还是后台定时任务重新发一遍 POST，IEPay 都分不清这是同一笔申请，结果就是**原路退两次钱**。

所以退款必须遵守三条铁律：

1. **彻底关掉 HTTP 自动重试**（例如 OkHttp 设 `retryOnConnectionFailure(false)` 且请求体设为不可重放的 `isOneShot() = true`）。
2. **同一笔支付单一次只允许退一笔**，不并发提交。
3. **先改数据库，再发 HTTP 请求**，后续全靠查单核对**累计退款金额** `data.refunded_amount`：

```mermaid
flowchart TD
    A["1. 记下退款单（待提交）<br/>先调 V3 查单核对已退基线"]
    B["2. 数据库先改「处理中」<br/>关掉重试，只发一次退款 POST"]
    C["3. 定时调 V3 查单<br/>按 1 ulp 解析累计退款"]
    D{"累计值 ==<br/>已退 + 本次？"}
    S["退款完成"]
    R["转人工核对<br/>基线异常 · 被拒 · 超 15 分钟"]

    A --> B --> C --> D
    D -->|"是"| S
    D -->|"15 分钟内"| C
    A -.->|"基线不一致"| R
    B -.->|"网关拒绝"| R
    D -.->|"超时"| R
```

即使提交时真的超时，下一轮定时任务看到数据库里已经是「处理中」，绝不再发第二次 POST，只会不断查单。等累计值等于「此前已确认退款 + 本次申请」且不超过实付总额（结算前退款状态为 `2`，结算后退款状态为 `4`），才记为完成。超过 15 分钟还没对上账，就转人工去 IEPay 商户后台核实。

::: details V3 退款实测请求与响应

```bash
curl 'https://mypaynz.com/api/v3/refund' \
  --header 'X-Requested-With: XMLHttpRequest' \
  --form 'mid=YOUR_MERCHANT_ID' \
  --form 'out_trade_no=R20261203000127P001' \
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

退款完成后的查单节选：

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

附加费的退法也要先定清楚：部分退款（如缺货）按商品本金退；退清最后一笔剩余本金或取消整单时，用「已确认实付 − 此前实际已退」计算申请金额，把剩余附加费一并退回。小程序订单详情页在存在进行中的退款时，每 5 秒轮询一次订单状态（页面隐藏或退出时清理定时器），买家不用退出重进就能看到「已退款」。

## 取消订单别急着还库存，以及上线前该测什么

写惯国内微信支付的开发者，容易在订单超时或买家点取消时顺手关单并立刻把库存还回货架。

在 IEPay 这条链路里，一旦发过预下单，后端没法在本地瞬间确认微信收银台已经关掉。买家可能在点取消或倒计时归零的同一秒完成了指纹支付，回调还在路上。如果立刻返还库存，货被别人买走，下一秒扣款通知到了就会超卖。

更稳妥的做法是把**订单**和**渠道支付记录**拆开存（一笔订单可以对应多笔支付尝试，比如交易号后缀从 `P001` 递增到 `P002`）。只要还有未关闭的支付记录，取消或超时只先标为「取消确认中」，由后台定时查单：等网关返回明确的关闭状态，或者下单超过 20 秒后明确返回 `107 Data not exist.`，才真正关闭并释放库存。万一旧单事后又收到扣款通知，直接把这笔迟到付款送进自动原路退款队列，不改动主订单和库存。

上线正式收款前，拿一笔小额真钱（比如 NZD 2.50，再补一笔 203 分的退款）在真机上逐条走完下面六项，就能把绝大多数坑挡在发布之前：

| 验收项   | 真机操作                                 | 通过标准                                         |
| -------- | ---------------------------------------- | ------------------------------------------------ |
| 拉起支付 | 调 V2 `mini_pay` 并在真机点付款          | 返回 `code: 200` 且 AppID 一致，顺利弹出收银台   |
| 报价变更 | 让页面估算金额与渠道报价故意差 1 分      | 弹窗提示新总额，买家确认后才拉起收银台           |
| 关窗续付 | 弹出收银台后点关闭，再次点击支付         | 复用同一交易号与缓存参数，不生成多余交易         |
| 回调入账 | 真机付款后，手动重放一次同一回调 URL     | 返回纯文本 `SUCCESS`，按含费实付入账，重复不重记 |
| 浮点退款 | 分别退 250 分和 203 分，并模拟一次超时   | `202.99999999999997` 正常对账，超时绝不重发 POST |
| 取消并发 | 预下单后直接点取消订单                   | 确认渠道未收款后再释放库存，不重复返还           |
