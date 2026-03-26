#!/bin/bash

# InfluxDB Token Setup Script
# This script creates an InfluxDB token and updates environment variables

set -e

# Configuration
INFLUXDB_URL="${INFLUXDB_URL:-http://influxdb:8086}"
INFLUXDB_ADMIN_USER="${DOCKER_INFLUXDB_INIT_USERNAME:-admin}"
INFLUXDB_ADMIN_PASSWORD="${DOCKER_INFLUXDB_INIT_PASSWORD:-adminpassword}"
INFLUXDB_ORG="${DOCKER_INFLUXDB_INIT_ORG:-myorg}"
INFLUXDB_BUCKET="${DOCKER_INFLUXDB_INIT_BUCKET:-mybucket}"
TOKEN_NAME="${INFLUXDB_TOKEN_NAME:-backend-token}"
MAX_RETRIES=30
RETRY_INTERVAL=5

# Use the initialized admin token directly for API authentication
ADMIN_TOKEN="${DOCKER_INFLUXDB_INIT_ADMIN_TOKEN}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to wait for InfluxDB to be ready
wait_for_influxdb() {
    log_info "Waiting for InfluxDB to be ready..."
    
    for i in $(seq 1 $MAX_RETRIES); do
        if curl -s -f "${INFLUXDB_URL}/health" > /dev/null 2>&1; then
            log_info "InfluxDB is ready!"
            return 0
        fi
        
        log_info "Attempt $i/$MAX_RETRIES: InfluxDB not ready yet, waiting ${RETRY_INTERVAL}s..."
        sleep $RETRY_INTERVAL
    done
    
    log_error "InfluxDB failed to start within expected time"
    return 1
}

# (removed) get_admin_token - we rely on DOCKER_INFLUXDB_INIT_ADMIN_TOKEN via Authorization header

# Function to create new token
create_token() {
    log_info "Creating InfluxDB token: $TOKEN_NAME"
    
    # Create token using API
    TOKEN_RESPONSE=$(curl -s -X POST \
        -H "Authorization: Token ${ADMIN_TOKEN}" \
        -H "Content-Type: application/json" \
        -d "{
            \"description\": \"${TOKEN_NAME}\",
            \"orgID\": \"$(get_org_id)\",
            \"permissions\": [
                {
                    \"action\": \"read\",
                    \"resource\": {
                        \"type\": \"buckets\"
                    }
                },
                {
                    \"action\": \"write\",
                    \"resource\": {
                        \"type\": \"buckets\"
                    }
                }
            ]
        }" \
        "${INFLUXDB_URL}/api/v2/authorizations")
    
    INFLUXDB_TOKEN=$(echo "$TOKEN_RESPONSE" | jq -r '.token' 2>/dev/null || echo "")
    
    if [ -z "$INFLUXDB_TOKEN" ] || [ "$INFLUXDB_TOKEN" = "null" ]; then
        log_error "Failed to create token. Response: $TOKEN_RESPONSE"
        return 1
    fi
    
    log_info "Token created successfully"
}

# Function to get organization ID
get_org_id() {
    curl -s -H "Authorization: Token ${ADMIN_TOKEN}" \
        "${INFLUXDB_URL}/api/v2/orgs" | \
        jq -r ".orgs[] | select(.name == \"${INFLUXDB_ORG}\") | .id"
}

# Function to update environment file
update_env_file() {
    local env_file="${1:-/app/.env}"
    
    log_info "Updating environment file: $env_file"
    
    # Create .env file if it doesn't exist
    if [ ! -f "$env_file" ]; then
        touch "$env_file"
    fi
    
    # Update or add INFLUXDB_TOKEN
    if grep -q "^INFLUXDB_TOKEN=" "$env_file"; then
        grep -v "^INFLUXDB_TOKEN=" "$env_file" > "${env_file}.tmp" && mv "${env_file}.tmp" "$env_file"
    fi
    printf "\nINFLUXDB_TOKEN=%s\n" "${INFLUXDB_TOKEN}" >> "$env_file"
    
    # Update or add INFLUXDB_ORG
    if grep -q "^INFLUXDB_ORG=" "$env_file"; then
        grep -v "^INFLUXDB_ORG=" "$env_file" > "${env_file}.tmp" && mv "${env_file}.tmp" "$env_file"
    fi
    printf "INFLUXDB_ORG=%s\n" "${INFLUXDB_ORG}" >> "$env_file"
    
    # Update or add INFLUXDB_BUCKET
    if grep -q "^INFLUXDB_BUCKET=" "$env_file"; then
        grep -v "^INFLUXDB_BUCKET=" "$env_file" > "${env_file}.tmp" && mv "${env_file}.tmp" "$env_file"
    fi
    printf "INFLUXDB_BUCKET=%s\n" "${INFLUXDB_BUCKET}" >> "$env_file"
    
    log_info "Environment file updated successfully"
}

# Main execution
main() {
    log_info "Starting InfluxDB token setup..."
    
    # Wait for InfluxDB to be ready
    wait_for_influxdb || exit 1
    
    # Create new token
    create_token || exit 1
    
    # Update environment file
    update_env_file || exit 1
    
    log_info "InfluxDB token setup completed successfully!"
    log_info "Token: ${INFLUXDB_TOKEN:0:20}..."
    log_info "Organization: $INFLUXDB_ORG"
    log_info "Bucket: $INFLUXDB_BUCKET"
    log_info "Environment file updated with INFLUXDB_TOKEN"
}

# Run main function
main "$@"