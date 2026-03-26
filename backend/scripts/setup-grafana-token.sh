#!/bin/bash

# Grafana Service Account Setup Script
# This script creates a Grafana service account with admin role and generates a token

set -e

# Configuration
GRAFANA_URL="${GRAFANA_URL:-http://grafana:3000}"
GRAFANA_ADMIN_USER="${GRAFANA_ADMIN_USER:-admin}"
GRAFANA_ADMIN_PASSWORD="${GRAFANA_ADMIN_PASSWORD:-admin}"
SERVICE_ACCOUNT_NAME="${GRAFANA_SERVICE_ACCOUNT_NAME:-backend-service}"
TOKEN_NAME="${GRAFANA_TOKEN_NAME:-backend-token}"
MAX_RETRIES=30
RETRY_INTERVAL=5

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

# Function to wait for Grafana to be ready
wait_for_grafana() {
    log_info "Waiting for Grafana to be ready..."
    
    for i in $(seq 1 $MAX_RETRIES); do
        if curl -s -f "${GRAFANA_URL}/api/health" > /dev/null 2>&1; then
            log_info "Grafana is ready!"
            return 0
        fi
        
        log_info "Attempt $i/$MAX_RETRIES: Grafana not ready yet, waiting ${RETRY_INTERVAL}s..."
        sleep $RETRY_INTERVAL
    done
    
    log_error "Grafana failed to start within expected time"
    return 1
}

# Function to create service account
create_service_account() {
    log_info "Creating Grafana service account: $SERVICE_ACCOUNT_NAME"
    
    # Check if service account already exists
    EXISTING_SA=$(curl -s -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" \
        "${GRAFANA_URL}/api/serviceaccounts/search?query=${SERVICE_ACCOUNT_NAME}" \
        | jq -r '.serviceAccounts[] | select(.name == "'${SERVICE_ACCOUNT_NAME}'") | .id' 2>/dev/null || echo "")
    
    if [ -n "$EXISTING_SA" ]; then
        log_warn "Service account '$SERVICE_ACCOUNT_NAME' already exists with ID: $EXISTING_SA"
        SERVICE_ACCOUNT_ID="$EXISTING_SA"
    else
        # Create new service account
        RESPONSE=$(curl -s -X POST \
            -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" \
            -H "Content-Type: application/json" \
            -d "{
                \"name\": \"${SERVICE_ACCOUNT_NAME}\",
                \"role\": \"Admin\",
                \"isDisabled\": false
            }" \
            "${GRAFANA_URL}/api/serviceaccounts")
        
        SERVICE_ACCOUNT_ID=$(echo "$RESPONSE" | jq -r '.id' 2>/dev/null || echo "")
        
        if [ -z "$SERVICE_ACCOUNT_ID" ] || [ "$SERVICE_ACCOUNT_ID" = "null" ]; then
            log_error "Failed to create service account. Response: $RESPONSE"
            return 1
        fi
        
        log_info "Service account created successfully with ID: $SERVICE_ACCOUNT_ID"
    fi
}

# Function to generate token
generate_token() {
    log_info "Generating token for service account: $SERVICE_ACCOUNT_ID"
    
    # Check if token already exists
    TOKEN_RESPONSE=$(curl -s -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" \
        "${GRAFANA_URL}/api/serviceaccounts/${SERVICE_ACCOUNT_ID}/tokens")
    
    log_info "Token response: $TOKEN_RESPONSE"
    
    EXISTING_TOKEN_ID=$(echo "$TOKEN_RESPONSE" | jq -r '.[] | select(.name == "'${TOKEN_NAME}'") | .id' 2>/dev/null || echo "")
    
    if [ -n "$EXISTING_TOKEN_ID" ] && [ "$EXISTING_TOKEN_ID" != "null" ]; then
        log_warn "Token '$TOKEN_NAME' already exists with ID: $EXISTING_TOKEN_ID"
        log_info "Deleting existing token to generate a new one..."
        
        # Delete existing token
        DELETE_RESPONSE=$(curl -s -X DELETE \
            -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" \
            "${GRAFANA_URL}/api/serviceaccounts/${SERVICE_ACCOUNT_ID}/tokens/${EXISTING_TOKEN_ID}")
        
        log_info "Delete response: $DELETE_RESPONSE"
    fi
    
    # Generate new token
    log_info "Generating new token..."
    RESPONSE=$(curl -s -X POST \
        -u "${GRAFANA_ADMIN_USER}:${GRAFANA_ADMIN_PASSWORD}" \
        -H "Content-Type: application/json" \
        -d "{
            \"name\": \"${TOKEN_NAME}\",
            \"secondsToLive\": 0
        }" \
        "${GRAFANA_URL}/api/serviceaccounts/${SERVICE_ACCOUNT_ID}/tokens")
    
    log_info "Token generation response: $RESPONSE"
    
    GRAFANA_TOKEN=$(echo "$RESPONSE" | jq -r '.key' 2>/dev/null || echo "")
    
    if [ -z "$GRAFANA_TOKEN" ] || [ "$GRAFANA_TOKEN" = "null" ]; then
        log_error "Failed to generate token. Response: $RESPONSE"
        return 1
    fi
    
    log_info "Token generated successfully"
}

# Function to update environment file
update_env_file() {
    local env_file="${1:-/app/.env}"
    
    log_info "Updating environment file: $env_file"
    
    # Create .env file if it doesn't exist
    if [ ! -f "$env_file" ]; then
        touch "$env_file"
    fi
    
    # Replace existing GRAFANA_API_KEY or add new one
    if grep -q "^GRAFANA_API_KEY=" "$env_file"; then
        # Remove all existing GRAFANA_API_KEY lines and add the new one
        grep -v "^GRAFANA_API_KEY=" "$env_file" > "${env_file}.tmp" && mv "${env_file}.tmp" "$env_file"
    fi
    printf "\nGRAFANA_API_KEY=%s\n" "${GRAFANA_TOKEN}" >> "$env_file"
    
    # Add GRAFANA_URL if not set
    if ! grep -q "^GRAFANA_URL=" "$env_file"; then
        echo "\nGRAFANA_URL=${GRAFANA_URL}\n" >> "$env_file"
    fi
    
    log_info "Environment file updated successfully"
}

# Main execution
main() {
    log_info "Starting Grafana service account setup..."
    
    # Wait for Grafana to be ready
    wait_for_grafana || exit 1
    
    # Create service account
    create_service_account || exit 1
    
    # Generate token
    generate_token || exit 1
    
    # Update environment file
    update_env_file || exit 1
    
    log_info "Grafana service account setup completed successfully!"
    log_info "Service Account ID: $SERVICE_ACCOUNT_ID"
    log_info "Token: ${GRAFANA_TOKEN:0:20}..."
    log_info "Environment file updated with GRAFANA_API_KEY"
}

# Run main function
main "$@"
