#!/bin/bash
# 打补丁后自检：源码标记 + 构建产物/线上行为（可选）
set -uo pipefail
cd "$(dirname "$0")/.."
ok=0; bad=0
chk() { if eval "$2" >/dev/null 2>&1; then printf 'PASS  %s\n' "$1"; ok=$((ok+1)); else printf 'FAIL  %s\n' "$1"; bad=$((bad+1)); fi; }
chk "P1 渠道余额 15s 超时"      "grep -q 'context.WithTimeout(context.Background(), 15\*time.Second)' controller/channel-billing.go"
chk "P2 Turnstile 内部豁免"     "grep -q 'X-Internal-Gateway' middleware/turnstile-check.go"
chk "P3 用户名长度 255"         "grep -q 'validate:\"max=255\"' model/user.go"
chk "P4 兑换码有效期接口"        "grep -q 'func GetUserRedemptionExpiry' controller/user.go && grep -q 'redemption/:id' router/api-router.go"
chk "P5 日志聚合接口"           "grep -q 'func GetUserLogSummary' controller/log.go && grep -q 'self/summary' router/api-router.go"
chk "P6 定价倍率徽章"           "grep -q '官方价' web/src/features/pricing/components/model-card.tsx"
chk "P7 VERSION 非空"           "[ -s VERSION ]"
chk "P8 订阅支付按汇率换算"      "grep -q 'payMoney := plan.PriceAmount \* operation_setting.USDExchangeRate' controller/subscription_payment_epay.go && grep -q 'payMoney := plan.PriceAmount \* operation_setting.USDExchangeRate' controller/subscription_payment_waffo_pancake.go"
chk "P9 前端订阅价跟随货币配置"  "grep -q 'formatCurrencyFromUSD(Number(plan.price_amount' web/src/features/wallet/components/subscription-plans-card.tsx && grep -q 'formatCurrencyFromUSD(Number(plan.price_amount' web/src/features/subscriptions/components/dialogs/subscription-purchase-dialog.tsx"
echo "---- PASS=$ok FAIL=$bad ----"
[ "$bad" = "0" ]
