#!/usr/bin/env bash
# Ledger API — curl demo
#
# Walks through the full API happy path plus two error cases.
# Requires the server to be running before executing.
#
# Usage:
#   ./scripts/curl-demo.sh              # targets http://localhost:5000
#   ./scripts/curl-demo.sh http://host  # custom base URL

set -euo pipefail

BASE_URL="${1:-http://localhost:5000}"

# Fixed IDs match the spec examples and test suite for easy cross-reference
DEBIT_ID="fa967ec9-5be2-4c26-a874-7eeeabfc6da8"
CREDIT_ID="dbf17d00-8701-4c4e-9fc5-6ae33c324309"
TRANSACTION_ID="3256dc3c-7b18-4a21-95c6-146747cf2971"

sep()  { echo ""; echo "── $* "; }
line() { echo "══════════════════════════════════════════════════"; }

line
echo "  Ledger API — curl demo"
echo "  Target: $BASE_URL"
line

sep "Health check"
curl --silent "$BASE_URL/health"
echo ""

sep "POST /accounts — debit account (Discretionary Funds)"
curl --silent --request POST \
  --url "$BASE_URL/accounts" \
  --header 'Content-Type: application/json' \
  --data "{
    \"id\":        \"$DEBIT_ID\",
    \"name\":      \"Discretionary Funds\",
    \"direction\": \"debit\"
  }"
echo ""

sep "POST /accounts — credit account (Cash)"
curl --silent --request POST \
  --url "$BASE_URL/accounts" \
  --header 'Content-Type: application/json' \
  --data "{
    \"id\":        \"$CREDIT_ID\",
    \"name\":      \"Cash\",
    \"direction\": \"credit\"
  }"
echo ""

sep "POST /transactions — \$100 cash withdrawal"
curl --silent --request POST \
  --url "$BASE_URL/transactions" \
  --header 'Content-Type: application/json' \
  --data "{
    \"id\":   \"$TRANSACTION_ID\",
    \"name\": \"Cash withdrawal\",
    \"entries\": [
      { \"direction\": \"debit\",  \"account_id\": \"$DEBIT_ID\",  \"amount\": 100 },
      { \"direction\": \"credit\", \"account_id\": \"$CREDIT_ID\", \"amount\": 100 }
    ]
  }"
echo ""

sep "GET /accounts/:id — debit account (expect balance: 100)"
curl --silent "$BASE_URL/accounts/$DEBIT_ID"
echo ""

sep "GET /accounts/:id — credit account (expect balance: 100)"
curl --silent "$BASE_URL/accounts/$CREDIT_ID"
echo ""

sep "GET /transactions/:id"
curl --silent "$BASE_URL/transactions/$TRANSACTION_ID"
echo ""

sep "Error: unbalanced transaction (expect 422)"
curl --silent --request POST \
  --url "$BASE_URL/transactions" \
  --header 'Content-Type: application/json' \
  --data "{
    \"entries\": [
      { \"direction\": \"debit\",  \"account_id\": \"$DEBIT_ID\",  \"amount\": 100 },
      { \"direction\": \"credit\", \"account_id\": \"$CREDIT_ID\", \"amount\": 50  }
    ]
  }"
echo ""

sep "Error: unknown account_id (expect 404)"
curl --silent --request POST \
  --url "$BASE_URL/transactions" \
  --header 'Content-Type: application/json' \
  --data "{
    \"entries\": [
      { \"direction\": \"debit\",  \"account_id\": \"00000000-0000-0000-0000-000000000000\", \"amount\": 100 },
      { \"direction\": \"credit\", \"account_id\": \"$CREDIT_ID\",                           \"amount\": 100 }
    ]
  }"
echo ""

line
echo "  Demo complete."
line
