---
title: 建在 Bug 上的 IEPay 为什么还能给微信小程序收钱
date: 2026-12-02
tags:
  - 微信小程序
  - 支付
  - 新西兰
description: 顺着新西兰微信小程序接入 IEPay 的真实联调，讲清跨境收单怎么运作，也看看一个退 203 分会返回 202.99999999999997 分的支付网关为什么还能跑起来。
outline: deep
aside: true
---

# 建在 Bug 上的 IEPay 为什么还能给微信小程序收钱

<!-- DESC SEP -->

顺着新西兰微信小程序接入 [IEPay](https://mypaynz.com/) 的真实联调，讲清跨境收单怎么运作，也看看一个退 203 分会返回 `202.99999999999997` 分的支付网关为什么还能跑起来。

<!-- DESC SEP -->

向 [IEPay](https://mypaynz.com/) 申请退 `203` 分，几十秒后去调查单接口，返回的累计退款金额是 **`202.99999999999997`**。再去翻它的 [V3 退款文档](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction)，入参 `amount` 的类型写着 `int(10)`，单位是分。

这只是我们在新西兰给一家农场商店做微信小程序时撞上的其中一个切面。同一套文档里，V3 下单接口点名要你传小程序的 `openid`，下单成功却不给拉起微信收银台的参数；真正能用的 V2 接口，五种语言的示例代码和成功响应全都写着 `//coming soon`；退款接口没有退款单号；交易状态从 `0` 排到 `4`，里面没有“已关闭”。

可它确实每天都在替新西兰商户收钱，我们的牛油果订单也靠它跑通了收款、对账和多次部分退款。支付网关本来该替商户挡住外部世界的不确定性，为什么一个看起来建在 Bug 之上的系统也能转得起来？顺着一笔跨境订单从拉起收银台到原路退款的完整路径拆下去，答案会一点点浮出来。

## 小程序不碰钱，跨境多出一道换汇

在中国内地做微信小程序，商家可以直接向微信申请商户号，买家付人民币，商家收人民币。生意搬到新西兰，商品按纽币（NZD）标价，货款要进新西兰本地公司的银行账户，内地直连商户号就走不通了，中间必须接一家当地收单机构。买家在微信里照常付人民币，微信按实时汇率换汇，IEPay 再把纽币结算给商户。微信小程序在 IEPay 里的通道编号是 `IE0026`。

无论境内直连还是境外中转，微信小程序支付都守着同一条安全边界，**小程序前端本身不能直接扣钱**。小程序代码跑在买家手机上，把商户密钥或应付金额的决定权放在前端等于公开。因此每次付款都分成两步，先由小程序调用 [`wx.login`](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/login/wx.login.html) 拿到当前买家在这个小程序下的身份标识 `openid`，连同订单号交给自家后端；后端拿着 `openid` 和金额去网关“预下单”，换回一张一次性的付款凭证，再交给小程序调用 [`wx.requestPayment`](https://developers.weixin.qq.com/miniprogram/dev/api/payment/wx.requestPayment.html) 弹出微信原生收银台。

把四个参与方摆到一张图里，资金与消息的走向很清楚。

```mermaid
flowchart TD
    MP["微信小程序<br/>wx.login 拿 openid · 弹出收银台"]
    BE["商户后端<br/>预下单 · 验签查单 · 发起退款"]
    IE["IEPay 网关（纽币结算）<br/>V2 a.mypaynz.com · V3 mypaynz.com"]
    WX["微信支付<br/>扣人民币 · 实时换汇"]

    MP -->|"1. 提交订单与确认金额"| BE
    BE -->|"2. 预下单并查询报价"| IE
    IE -.->|"3. 向微信换取 prepay_id"| WX
    MP -->|"4. wx.requestPayment 付款"| WX
    IE -->|"5. GET 回调 + 后端主动回查"| BE
```

按职责划分，中间那家支付网关要替商户办好五件事，创建交易并发放收银台凭证、给出确定的应收金额、付款后可靠通知商户、支持安全的退款，以及关闭未付款的旧交易。

在 IEPay 这里，这五件事散落在两个域名和两代接口上。照着官方文档全套写 V3，微信收银台永远弹不出来。实测跑通的方案必须混用 V2 和 V3，五个入口凑齐了三种请求编码、三套签名算法，连“请求成功”都有三种长相。V2 常规接口回字符串 `"is_success": "TRUE"`，小程序预下单回数字 `"code": 200`，V3 接口则要求外层 `"success": true` 与 `"status": true` 两个布尔值同时为真。

| 用途         | 版本 | 接口地址                                   | 请求格式                                   | 签名算法                                                                                     |
| ------------ | ---- | ------------------------------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 小程序预下单 | V2   | `https://a.mypaynz.com/wechatApi/mini_pay` | `POST` `application/x-www-form-urlencoded` | 按键名排序拼串 + 密钥，MD5                                                                   |
| 微信参考汇率 | V2   | `https://a.mypaynz.com/rate/forex_rate`    | `POST` `application/x-www-form-urlencoded` | 按键名排序拼串 + 密钥，MD5                                                                   |
| 查单         | V3   | `https://mypaynz.com/api/v3/query`         | `GET` 查询串                               | 按键名排序拼串（不含 `sign_type`）+ 密钥，SHA256                                             |
| 退款         | V3   | `https://mypaynz.com/api/v3/refund`        | `POST` `multipart/form-data`               | 按键名排序拼串（不含 `sign_type`）+ 密钥，SHA256                                             |
| 付款异步回调 | 通用 | 商户自建 `notify_url`                      | `GET` 查询串                               | 按[回调文档](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes)固定顺序直拼 MD5 |

指望写一个通用 HTTP 请求构造器统一处理它们会非常痛苦，老老实实按接口各自封装反而最清爽。

## V3 忘了给凭证，能用的 V2 写着 coming soon

写第一行代码前，先会撞上微信的一道前置校验。微信要求收单商户号必须先与小程序的 `AppID` 建立绑定关系，防止有人拿别人的商户号冒充你的小程序收款。

刚拿到商户号和 API 密钥时，我们照着 [V3 交易文档](https://docs.mypaynz.com/1-rest-api/4-transaction/) 调了 `POST https://mypaynz.com/api/v3/payment`，测试一笔 NZD 2.00 的订单。网关回了一个 `HTTP 500`，正文只有 `{"message":"Server Error"}`。拿着同一个单号去查 `/api/v3/query`，返回错误码 `107`（`Data not exist.`）。

配置未就绪本该返回 `4xx` 提示具体原因，回 `500` 很容易让人耗上几个小时排查自己的报文格式。我们直接把商户号、`IE0026`、小程序 `AppID`、商户单号、NZD 2.00 金额和精确到秒的 UTC 时间整理成邮件发给 IEPay。客服次日查出这个商户号还没向微信提交过小程序绑定申请，代交后说预计 3 到 5 个工作日，实际第二天上午微信侧就绑好了。联调前把这件事确认清楚，再配好公网 HTTPS 的 `notify_url`，如果开发环境和生产环境共用同一个商户号，给开发环境的交易号加个前缀（比如测试单用 `DR...P001`，正式单用 `R...P001`）避免撞单，就能省掉不少冤枉路。

翻开 V3 下单文档，参数表里专门列出了 `openid` 和 `mini_appid`，备注写着 `ONLY required when paytype is wechat mini`。任何人读到这里，都会顺理成章拿 V3 下单。

等 `AppID` 绑通，我们重调 `/api/v3/payment`。`500` 消失了，网关返回下单成功，去调 `/api/v3/query` 也能查到这笔状态为 `0`（`Unpay`）的待支付交易。唯独响应里没有拉起微信收银台必需的支付参数，查单接口同样不返回。另外我们传的金额是 `200` 分，查单回来的 `data.amount` 却变成了 `203`。

我们把单号和这两个具体问题发邮件去问。四个多小时后，客服回了一行字：

> You can visit the website https://docs.mypaynz.com/. For technical questions, please refer to this website.

于是我真的把整站文档从头到尾通读了一遍。

V3 那一章光让你传小程序参数，通篇没提过拿不到收银台凭证。真正管用的接口藏在旧版 V2 的 [WeChat mini Program Create Transaction](https://docs.mypaynz.com/1-rest-api/5-transaction/#wechat-mini-program-create-transaction)，地址是 `POST https://a.mypaynz.com/wechatApi/mini_pay`。点开详情，Curl、PHP、Golang、JavaScript、Java 五个代码示例标签页，连同底下的成功响应示例，整整齐齐写着同一行注释，`//coming soon`。页面底部的最后更新时间停在 2022 年 5 月 24 日。

再回头细看 V3 那页文档，很多古怪的地方就有了合理解释。同一个下单接口的请求说明，第一条写参数格式为 `Form URL-Encoded`，第二条写 `Set Content-Type: 'Content-Type: application/json;X-Requested-With=XMLHttpRequest'`，把另一个请求头用分号硬塞进了 `Content-Type`，第三条给出的 `curl` 示例却在用 `--form` 发送 `multipart/form-data`。底下的 `GET /api/v3/query` 原样复制了这三行，给一个没有请求体的 `GET` 请求规定了表单编码和 JSON 头，英文文档的示例标题还留着半句没删干净的中文，`## Create transaction  类似`。如果订单号重复，网关返回的失败报文写着 `"success": false, "status": false, "error_code": 0`。

好在 `mini_pay` 的参数表还在。我们在真机上测通了这个接口，它用表单格式提交，返回 `"code": 200`，`data` 里正是 `wx.requestPayment` 需要的五个字段。同一个商户号、同一个小程序，切过去之后微信收银台当场就弹了出来。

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

响应里的 `"signType": "MD5"` 顺便暴露了底层架构。微信支付自己的直连协议早在 API v3 就换成了非对称的 RSA 签名，只有老版 API v2 还在用 MD5 给小程序收银台签名。IEPay 底下接的正是微信早年的 v2 通道，后来给查单和退款套上了 V3 外壳，小程序预下单则一直留在老接口里。

把 `timeStamp`、`nonceStr`、`package`（保留 `prepay_id=` 前缀）、`signType`、`paySign` 发给小程序之前，后端要先核对 `data.appId` 与自家小程序一致，并且**把这五项参数存进数据库**。买家弹出收银台后如果点关闭、回到订单页再次点击支付，V3 查单接口拿不回这组凭证。续付时先调 V3 查单确认交易仍未付款（状态为 `0`）且本地未过期，直接复用入库的参数即可。

两代接口混着调，签名和响应解析各有一处暗坑。

第一处是 `sign_type`。[IEPay 签名说明](https://docs.mypaynz.com/1-rest-api/1-authentication/)写着，把除 `sign` 以外的所有参数按字母排序拼成 `key=value&...`（使用未 URL 编码的原始值），末尾直接拼上 API 密钥。V2 按这个规则算 MD5 就能通过。到了 V3 查单和退款，请求多了一个必填项 `sign_type=SHA256`。照文档字面意思把 `sign_type` 一块排进去算 SHA256，网关立刻回 `104 The signature is not matched.`。实测必须先拿业务字段算好 SHA256，最后再把 `sign` 和 `sign_type=SHA256` 附到请求上。顺带一提，V3 文档把 64 位十六进制的 SHA256 签名字段类型标成了 `string(32)`。

第二处是会变形的 `data`。V3 查单和退款成功时，`data` 是一个 JSON 对象；一旦遇到 `104` 签名错误或 `107` 交易不存在，`data` 会变成空数组 `[]`；遇上缺参数，又变成 `{"mid": ["The mid field is required."]}`。写过 PHP 的开发者对这一幕不会陌生，PHP 的 `array` 同时充当列表和字典，空的关联数组经过 `json_encode` 只能输出 `[]`，而那句英文提示正是 Laravel 表单校验器的默认文案。在 Java 这类静态类型语言里，先判断 `success && status` 且 `data` 为对象再映射交易实体，才能避免反序列化直接崩在类型转换上。

::: details V2、V3 与异步回调三种签名实现

```java
// V2 与 V3 主动请求共用：按键名排序拼接原始值，末尾直接拼密钥
static String joinSorted(Map<String, String> fields, String apiKey) {
    return new TreeMap<>(fields).entrySet().stream()
            .map(e -> e.getKey() + "=" + e.getValue())
            .collect(Collectors.joining("&")) + apiKey;
}

// V2（预下单 / 汇率）：算 MD5
fields.put("sign", md5Hex(joinSorted(fields, apiKey)));

// V3（查单 / 退款）：先算 SHA256，算完再放 sign_type，放早了会报 104 验签失败
fields.put("sign", sha256Hex(joinSorted(fields, apiKey)));
fields.put("sign_type", "SHA256");

// 异步 GET 回调：不排序、不带键名，按固定顺序直拼后算 MD5
String expected = md5Hex(tradeNo + outTradeNo + status + apiKey);
boolean valid = MessageDigest.isEqual(
        expected.getBytes(StandardCharsets.US_ASCII),
        sign.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII));
```

:::

## 标价 250 分，买家实付 254 分

前面那笔 200 分的测试单，查单回来变成了 `203` 分。收银台调通那天，我们真金白银买了一单 NZD 2.50 的牛油果。微信账单显示扣款折合 NZD 2.54，异步回调到了，查单也显示已支付，商城里的订单却一直卡在“待支付”。后端拿商品标价 `250` 分去核对渠道实收的 `254` 分，金额对不上，入账被当场拦下。

在中国内地扫码付款，标价多少就付多少，[微信支付向商户收的手续费](https://pay.wechatpay.cn/static/applyment_guide/applyment_detail_public.shtml)通常由商家自己消化。新西兰的零售惯例不同，很多店铺会把特定支付渠道的成本加在总价上由买家承担，叫做 _payment surcharge_，比如线下拍卡（PayWave）要加收一笔百分比费用，插卡走本地 EFTPOS 网络则免费。[新西兰商业委员会的支付指引](https://www.comcom.govt.nz/regulated-industries/retail-payments/making-and-accepting-payments/)要求附加费不得高于商户的实际通道成本，线上如有无法免除的手续费，需要在付款前向买家展示清楚。

这家商户的 IEPay 通道费率是 1.5%，配置为买家承担。200 分加 1.5% 刚好是 203 分；250 分乘 1.5% 得出 3.75 分，收了 254 分。我们试过四舍五入，也试过向上取整，两个公式都能算出 `200 → 203` 和 `250 → 254`。恰恰因为都能算对这两笔，才说明靠本地猜公式做对账迟早出事。碰上 `3.45` 分这种分界点，或者哪天网关在后台微调了费率，本地算出来的数字就会和网关差出 1 分钱，再次把付过钱的订单卡在门外。

凡是外部渠道会参与改价的支付系统，稳妥的做法都是把一笔交易拆成**三个金额**分别记录：

- **商品本金**（`250` 分），商品加运费的标价，作为 `total_fee` 传给 V2 `mini_pay`。
- **网关报价**（`254` 分），V2 预下单刚成功，先扣住支付参数不发，立刻用同一个 `out_trade_no` 调一次 [V3 查单](https://docs.mypaynz.com/1-rest-api/4-transaction/#query-transaction)，把未付交易返回的 `data.amount` 存进数据库锁死。
- **实际付款**（`254` 分），付款完成后再次查单，确认交易状态为已支付（`1`）或已结算（`3`），且实收金额与锁定的网关报价逐分相等，才正式入账。

下单前的结算页依然按 1.5% 向上取整给买家做含费预估；顺便想展示折合人民币的参考价，可以调[汇率接口](https://docs.mypaynz.com/1-rest-api/2-rate/) `POST https://a.mypaynz.com/rate/forex_rate`（同一 IP 每小时限 60 次，配 2 秒短超时和 5 分钟本地缓存即可）。万一结算页估算值跟锁定的网关报价差了 1 分（比如回归测试里本金 NZD 19.50，页面估出 19.80，网关报回 19.79），后端就先返回 `QUOTE_CHANGED`，让小程序弹窗请买家确认 `19.79`，确认后再把收银台参数发下去。

```mermaid
%%{init: {'sequence': {'width': 110, 'actorMargin': 28, 'boxMargin': 6}}}%%
sequenceDiagram
    participant MP as 小程序
    participant BE as 商户后端
    participant IE as IEPay
    participant WX as 微信支付

    MP->>BE: 发起支付（带页面估算金额）
    BE->>IE: V2 mini_pay（传本金 250）
    IE-->>BE: 返回并入库 5 项收银台参数
    BE->>IE: V3 query 查未付交易
    IE-->>BE: 返回 data.amount（锁定报价 254）

    opt 页面估算 != 网关报价
        BE-->>MP: 返回 QUOTE_CHANGED 与新报价
        MP->>BE: 买家弹窗确认后重新请求
    end

    BE-->>MP: 下发 5 项支付参数
    MP->>WX: wx.requestPayment
    WX-->>MP: 收银台完成（前端进入确认中）

    IE->>BE: GET 回调（仅作门铃提醒）
    BE->>IE: V3 query 核对状态与 254 分
    BE-->>IE: 纯文本返回 SUCCESS
    MP->>BE: 短轮询订单状态
    BE-->>MP: 返回已支付
```

## 只签三个字段的回调只能当门铃

买家在微信收银台输完密码，小程序端 `wx.requestPayment` 的 `success` 回调只代表收银台正常收起。买家付完立刻断网可能收不到 `success`，客户端状态也不能直接作为发货凭证，真正的到账信号要等服务端确认。

成熟的支付网关（如微信支付直连或 Stripe Webhook）会在回调请求体里带上实付金额、币种、付款时间和事件编号，再用带时间戳的签名锁住整段报文。

翻开 IEPay [其他支付方式的回调说明](https://docs.mypaynz.com/1-rest-api/7-callback/#other-paytypes)，它发来的是一个 `GET` 请求。签名放弃了前面的按键名排序，改成按固定位置把三个字段和密钥直接连起来算 MD5：

```text
md5(trade_no + out_trade_no + trade_status + apiKey)
```

这串输入里**没有金额**，也**没有时间戳**。`GET` 请求的完整查询串会默认躺进反向代理的访问日志，任何一条历史回调 URL 拿出来重放，签名永远合法。文档本身也颇具喜感，V2 页面末尾贴了一段 PHP 拼接示例，一行代码里把 `trade_no=` 和 `trade_status=SUCCESS` 各写了两次，结尾拼出了 `"&sign=". $pay_type."&sign=". $sign`；翻到专门的回调章节，银联通道要求返回 JSON `{"success":true,"error_code":0,}`（末尾多一个逗号，根本解析不了），微信和支付宝通道又要求返回纯文本 `SUCCESS`。

把这条 `GET` 回调纯粹当成“有人按门铃”就安全了。后端用常量时间比较（`MessageDigest.isEqual`）验过签名，只证明通知来自 IEPay，随后立刻调 `/api/v3/query` 拉取完整账单，核对商户单号、支付通道 `IE0026`、渠道流水号 `trade_no`、交易状态以及 `data.amount` 是否等于锁定报价，并按 `trade_no` 去重，确保重放多少次都只入账一回。

回复回调时记得单独声明 `text/plain` 输出纯文本 `SUCCESS`，绕开框架默认的 `{"code":200,"data":"SUCCESS"}` 统一包装。按回调文档说明，没收到纯文本 `SUCCESS` 时，微信通道会按 `0s、15s、15s、30s、3m、30m、1h` 的节奏重推，一个小时后彻底停发。因此后端还要配一个定时查单任务，哪怕七次回调全因网络抖动错过，也能主动把账收回来；小程序端则在收银台关闭后按 `600ms、1200ms、2400ms` 退避轮询自家后端，尽快把页面刷新成“已支付”。

::: details V3 查单实测请求与响应及小程序端调用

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
  // 后端 Java 实体避开关键字，将微信的 package 字段命名为 packages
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
          : reject(new Error('暂时无法发起微信支付，请重试')),
    })
  })
}
```

:::

## 202.99999999999997 分与消失的退款单号

收款跑顺后轮到测退款。第一笔拿实付 `254` 分的订单测试，调 [V3 退款接口](https://docs.mypaynz.com/1-rest-api/4-transaction/#refund-transaction) 传 `amount=250`（退商品本金，留下 4 分附加费），编码格式又换成了 `multipart/form-data`。提交当场返回 `data.status: 2`（结算前退款），几十秒后查单，`data.refunded_amount` 是干净的 `250`，买家微信收到了退款。

第二笔申请退 `203` 分，对账任务当场报了异常，IEPay 查单返回的 `data.refunded_amount` 变成了 **`202.99999999999997`**。后来我们在同一笔交易上测试多次部分退款，分批退本身可以走通，查回来的累计退款金额同样会拖着这样一串小数尾巴。

资金系统不用二进制浮点数算钱，几乎是后端开发入行第一周就会学到的铁律，要么全程用整数“分”，要么用十进制类型（Java 的 `BigDecimal`、数据库的 `DECIMAL`）。IEPay 的退款入参明明已经是整数分，查单吐出来的累计退款却带了 14 位小数，最可能的解释是网关内部把金额换算成了以“元”为单位的 [IEEE 754](https://en.wikipedia.org/wiki/IEEE_754) 双精度浮点数（`double`），返回时再乘回 `100`：

```text
2.50 * 100  =>  250.0
2.03 * 100  =>  202.99999999999997
```

这类缺陷最擅长在简单测试里潜伏。`0.50` 等于 $2^{-1}$，二进制能够精确表示，所以第一笔 `250` 分看不出丝毫破绽；`0.03` 在二进制里是无限循环小数，`2.03` 存进 `double` 时本就略小于真值，乘以 `100` 后落在了 `202.99999999999997`。

解析这个返回值时，直接按整数读取会抛异常，截断小数会让 `203` 分少掉 1 分，无脑四舍五入又会把真正少退了钱的 `202.99` 放过去。我们在解析方法里引入 [`Math.ulp`](<https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#ulp(double)>)，只认与最近整数分相差不超过 1 个浮点最小间距（ULP）的数字：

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

把 `0` 到 `1` 亿分逐个跑一遍 `(c / 100.0) * 100.0`，最大偏差恰好等于 `1 ulp`，所以判断条件要写 `<=`。这样 `202.99999999999997` 和 `203.00000000000003` 会被还原成 `203` 分，`202.99` 和 `203.000001` 则照常拦截。万一同一笔订单经历多轮部分退款，网关在浮点累加中攒出了超过 `1 ulp` 的偏差，方法会返回空值，把记录留给人工去商户后台核实，避免系统替网关乱认账。

浮点尾差顶多卡住对账，退款接口漏掉的另一个字段则会直接导致重复退钱。

所有跨网络的扣款与退款都会面对同一个难题，请求发出去了，连接却在等待响应时超时断开，此时你无从得知对端到底执行了没有。为了能安全重试，正规支付接口都会要求客户端传一个唯一的**幂等键**。微信支付的申请退款接口要求必填商户退款单号 [`out_refund_no`](https://pay.wechatpay.cn/doc/v3/merchant/4012791862)，白纸黑字保证“同一商户退款单号多次请求只退一笔”；Stripe 则通过请求头里的 [`Idempotency-Key`](https://docs.stripe.com/api/idempotent_requests) 合并重复请求。

再看 IEPay `/api/v3/refund` 的全部参数，`mid`、`out_trade_no`、`amount`、`sign`、`sign_type`。里面没有退款单号，而同一笔 `out_trade_no` 又支持多次部分退款。一旦 `amount=100` 的请求在回程超时，不论是 HTTP 客户端自动重试，还是后台任务重发一遍 `POST`，IEPay 都分不清这是刚才那笔的重试还是新发起的第二笔退款，买家会直接收到两笔钱。顺便一提，退款响应里字段名叫 `refunded`，到了查单响应里同一个累计值又改名叫 `refunded_amount`。

没有服务端幂等键，就必须在自己这边彻底掐断重发，改靠**累计退款金额**反推结果：

```mermaid
flowchart TD
    A["1. 本地建退款单（待提交）<br/>先调 V3 查单核对当前已退基线"]
    B["2. 数据库先落盘为「处理中」<br/>关掉 HTTP 重试，只发一次退款 POST"]
    C["3. 定时调 V3 查单<br/>按 1 ulp 解析累计 refunded_amount"]
    D{"累计值 ==<br/>此前已退 + 本次？"}
    S["退款完成"]
    R["转人工后台核对<br/>基线不符 · 网关拒绝 · 超 15 分钟"]

    A --> B --> C --> D
    D -->|"是"| S
    D -->|"未满 15 分钟"| C
    A -.->|"基线异常"| R
    B -.->|"明确拒绝"| R
    D -.->|"超时未平账"| R
```

同一笔支付单同一时刻只放行一笔在途退款，先把数据库状态改成“处理中”再发网络请求，OkHttp 设 `retryOnConnectionFailure(false)` 并把请求体标为不可重放的 `isOneShot`。即使提交时真的断网超时，下一轮定时任务看到“处理中”就会跳过提交，专心轮询查单。等累计值涨到“此前已退 + 本次申请”（结算前退款状态为 `2`，结算后为 `4`），才记为完成；超过 15 分钟还没对上，就转人工去商户后台查流水。至于附加费的退法，部分缺货退款按商品本金退，整单取消或退清最后一笔本金时按“实付总额 − 此前已退”计算，把剩余附加费一并退回。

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

## 没有关单接口时的取消与防超卖

写惯国内直连微信支付的开发者，在买家点击“取消订单”或付款倒计时归零时，通常会先调微信的关单接口掐断交易，随后立刻把商品库存加回货架。

翻遍 IEPay 的文档，既没有关单接口，V3 的状态枚举（`0` 未支付、`1` 已支付、`2` 结算前退款、`3` 已结算、`4` 结算后退款）里连一个表示“已关闭”的状态码都没有。一旦发过预下单，后端没法在本地瞬间作废买家手机上可能还开着的微信收银台。如果买家在点击取消或倒计时归零的同一秒按下了支付指纹，异步通知还在路上，而你已经把最后一份牛油果还回货架卖给了别人，下一秒款项到账就会超卖。

我们的做法是把**业务订单**和**渠道支付单**拆成两张表，一笔订单可以顺序生成 `P001`、`P002` 等多笔支付尝试。只要订单名下还有发出去未结清的支付单，取消或超时都先标为“取消确认中”，暂不释放库存。如果预下单当初根本没在网关建成功（下单超过 20 秒后查单明确返回 `107 Data not exist.`），可以安全关单并归还库存；长期停在未支付状态的单据，超过 15 分钟转入后台人工核对出口确认未收款后再关闭。万一订单已经关闭，事后又收到迟到的扣款通知，系统会把这笔异常收款单独隔离出来，自动送进原路退款队列，不去改动已关闭的订单和库存。

::: details 上线前真机验收清单

正式收款前，拿一笔小额真钱（例如 NZD 2.50，外加一笔 203 分的退款）在真机上逐条跑通下面六项，就能把主要风险挡在上线之前：

| 验收项         | 真机操作                           | 通过标准                                                     |
| -------------- | ---------------------------------- | ------------------------------------------------------------ |
| 拉起支付       | 调 V2 `mini_pay` 并在手机上点付款  | 返回 `code: 200` 且 `appId` 一致，顺利弹出微信收银台         |
| 报价变更       | 让结算页估算金额与网关报价差 1 分  | 弹窗提示新总额，买家确认后才下发收银台参数                   |
| 关窗续付       | 弹出收银台后关闭，回订单页再点支付 | 先查单确认未付，复用同一 `out_trade_no` 与已保存的五项参数   |
| 回调与重放     | 真机付款后，手动重放同一条回调 URL | 主动查单核对含费实付后入账，回纯文本 `SUCCESS`，重复不重记   |
| 浮点与部分退款 | 发起部分退款及 203 分退款          | `202.99999999999997` 还原为 203 分，累计退款对上，超时不重发 |
| 取消并发       | 预下单后立即取消未付订单           | 进入取消确认中暂不放库存，迟到扣款自动转入原路退款队列       |

:::

## 建在 Bug 上的系统为什么还能跑

把整条链路折腾完，我脑子里一直转着开头那个问题。文档写着 `//coming soon`、签名说明和实际校验对着干、回调不签金额、退款不带单号、查单吐出 `202.99999999999997`，这样一套系统为什么没有每天把账算塌？

平心而论，不难理解它长成今天这副模样的来由。作为一家服务本地商户的区域性收单机构，早年基于微信老接口搭起了 V2，线上跑着一批存量商户，老接口不敢轻易动；后来想重整出一套 V3，人手与排期有限，小程序预下单迟迟没搬过去，文档示例先敲一行 `//coming soon` 占住位置，一晃就是几年。

它依然能日复一日跑下去，靠的是垫在底下的四层缓冲。

第一层，真正碰钱的底座是微信支付。从 `mini_pay` 返回的 `MD5` 签名就能看出来，扣款、实时换汇、收银台防重付都由微信自己的交易核心兜着。IEPay 在中间负责的是境外商户报备、请求转发与纽币清结算，核心扣款链路并没有裸奔在那些拼错的文档示例上。

第二层，大多数日常金额刚好绕开了浮点陷阱。整元和 `.50` 在二进制里都能精确表示，我们测的第一笔 `250` 分退款就干干净净。只有撞上 `.03` 这类二进制无限循环小数，尾差才会露头，很多单价规整的店铺跑上大半年也未必会撞见一次。

第三层，本地零售的交易密度允许人工兜底。新西兰线下门店和社区团购的单量不像国内电商大促那样每秒成百上千，偶尔有一笔回调没接住、一笔退款对不上，店员登进商户后台看一眼流水就能手工平账，人力消化了接口留下的模糊地带。

第四层，剩下的窟窿由接入方的代码替它补上了。翻看我们小程序仓库的提交记录，从 11 月 27 日到 12 月 4 日这八天里，单是支付与退款模块就提交了 40 次，`payment` 包写下了 2468 行 Java 代码，外加“支付待核对”和“退款待核对”两个后台人工出口。一个本该薄薄一层的网关客户端，最后在商户这边长成了一台小心翼翼的状态机。
