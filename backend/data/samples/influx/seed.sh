# #!/bin/sh
# set -e

# BASE="http://influxdb:8086"
# ORG_NAME="${DOCKER_INFLUXDB_INIT_ORG:-myorg}"
# ADM_TOKEN="${DOCKER_INFLUXDB_INIT_ADMIN_TOKEN:-mytoken}"
# ADM="Authorization: Token $ADM_TOKEN"

# # ===== STEP 1 load data into INfluxDB =====
# echo "==> write latest.lp into myorg/mybucket"
# curl -sS --fail --request POST \
#   "$BASE/api/v2/write?org=myorg&bucket=mybucket&precision=ns" \
#   -H "$ADM" \
#   -H "Content-Type: text/plain; charset=utf-8" \
#   -H "Accept: application/json" \
#   --data-binary @/seed/air-sensor-data.lp || true


# echo "==> write latest-observations.lp into myorg/mybucket"
# curl -sS --fail --request POST \
#   "$BASE/api/v2/write?org=myorg&bucket=mybucket&precision=ns" \
#   -H "$ADM" \
#   -H "Content-Type: text/plain; charset=utf-8" \
#   -H "Accept: application/json" \
#   --data-binary @/seed/latest-observations.lp || true

# OID=$(
#   curl -sS -H "$ADM" "$BASE/api/v2/orgs?org=myorg" \
#   | sed -n '/"orgs"[[:space:]]*:/,/\]/{p}' \
#   | sed '1s/.*"orgs"[[:space:]]*:[[:space:]]*//; $s/\].*/]/'
#   )
# # OID=$(
# #   curl -sS -H "$ADM" "$BASE/api/v2/orgs?org=myorg" \
# #   | jq -r '.orgs[0].id'
# # )
# echo "orgId=$OID"

# echo "$OID"


# echo "==> done successfully!"
