# GP 补丁序列（new-api 定制）

> 基线：`v1.0.0-rc.52`（当前生产分支 `upgrade/rc52-gp`）｜旧分项补丁基线为 `v1.0.0-rc.45`
> 生成：2026-11-12，由 `/opt/new-api-gp-src` 工作区与基线 `git diff` 导出
> 校验：全部补丁在干净 worktree（`git worktree add --detach /tmp/rc45-test 6cf0d90`）上
> `git apply --check` 全部 OK；顺序应用后 7 个文件与生产工作区 **逐字节一致**（cmp SAME）

## 文件

| 补丁 | 内容 | 涉及文件 |
|---|---|---|
| `0000-gp-all-in-one.patch` | 全部 6 项改动的合并补丁（升级时优先试这个） | 7 个 |
| `0001-channel-billing-timeout.patch` | 渠道余额查询 15s 超时 + 响应体关闭/排水 | `controller/channel-billing.go` |
| `0002-turnstile-internal-gateway.patch` | Turnstile 内部网关豁免（`X-Internal-Gateway`） | `middleware/turnstile-check.go` |
| `0003-user-name-length.patch` | username/display_name 长度 20→255 | `model/user.go` |
| `0004a-redemption-expiry-controller.patch` | 兑换码有效期接口（控制器） | `controller/user.go` |
| `0004b-redemption-expiry-route.patch` | `GET /api/user/redemption/:id` 路由 | `router/api-router.go` |
| `0005a-log-self-summary-controller.patch` | 日志用量聚合接口（控制器） | `controller/log.go` |
| `0005b-log-self-summary-route.patch` | `GET /api/log/self/summary` 路由 | `router/api-router.go` |
| `0006-pricing-ratio-badge.patch` | 定价页倍率徽章 + 悬浮明细 | `web/src/features/pricing/components/model-card.tsx` |
| `0007-subscription-currency-cny.patch` | **订阅支付按 USDExchangeRate 换算人民币**；前端订阅价改用 `formatCurrencyFromUSD` | `controller/subscription_payment_epay.go`、`subscription_payment_waffo_pancake.go`、`subscription-plans-card.tsx`、`subscription-purchase-dialog.tsx` |
| `0000-gp-all-in-one-rc52.patch` | **rc52 基线完整补丁**（一键应用，含 0001~0007 全部 + 定价页修复） | 13 个文件 |

## 使用

```bash
cd /opt/new-api-gp-src
./gp-patches/apply-all.sh --check   # 只检查能否干净应用
./gp-patches/apply-all.sh           # 顺序应用
./gp-patches/verify.sh              # 源码标记自检（VERSION 需另行写入）
```

升级上游后的推荐流程：

```bash
git fetch origin --tags            # 需先 git fetch --unshallow
git checkout -b gp-patched-<new> origin/main
git apply --3way gp-patches/0000-gp-all-in-one.patch   # 冲突则改用 0001~0006 逐个打
./gp-patches/apply-all.sh --check
./gp-patches/verify.sh
cd web && bun install && bun run build   # 前端改动必须重新构建
```

## 注意

- `router/api-router.go` 的两处路由已拆成 `0004b` / `0005b`，**必须两个都打**；旧补丁 `gp-local-rc45-misc-*.patch` 只含 0004b，**缺 0005b**。
- `VERSION` 当前为空文件，发布前必须写入版本号；`verify.sh` 的 P7 会因此报 FAIL。
- 补丁只覆盖**代码**；`docker-compose.yml` 的 `SQL_DSN`、Caddy、iptables、`options` 定价、渠道配置属于**部署/数据层配置**，不在 Git 内，升级后需按《GP中转站-补丁登记册》第 7 节复核。

## 自检项（verify.sh）

| 编号 | 检查内容 |
|---|---|
| P1 | 渠道余额查询 15s 超时 |
| P2 | Turnstile 内部网关豁免 |
| P3 | 用户名长度 255 |
| P4 | 兑换码有效期接口 |
| P5 | 日志聚合接口 |
| P6 | 定价倍率徽章 |
| P7 | VERSION 非空 |
| P8 | **订阅支付按 USDExchangeRate 换算人民币** |
| P9 | **前端订阅价跟随货币配置（formatCurrencyFromUSD）** |

## rc52 基线上线流程（当前使用）

```bash
cd /opt/new-api-gp-src
git fetch fork
git checkout upgrade/rc52-gp
git apply --3way gp-patches/0000-gp-all-in-one-rc52.patch   # 全新基线时使用
./gp-patches/verify.sh
docker build -t new-api:gp-<tag> .
```
