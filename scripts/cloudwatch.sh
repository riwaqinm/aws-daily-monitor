#!/bin/bash

source "$(dirname "$0")/common.sh"

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="$PROJECT_DIR/data/raw"

mkdir -p "$DATA_DIR"

log_message "Starting CloudWatch metrics collection..."

aws cloudwatch get-metric-statistics \
    --namespace AWS/EC2 \
    --metric-name CPUUtilization \
    --dimensions Name=InstanceId,Value=i-06810d954023c9a3c \
    --start-time "$(date -u -d '24 hours ago' +%Y-%m-%dT%H:%M:%SZ)" \
    --end-time "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    --period 3600 \
    --statistics Average \
    --output json \
    > "$DATA_DIR/ec2-cpu.json"

if [ $? -eq 0 ]; then
    log_message "CloudWatch CPU metrics collected successfully."
else
    log_message "ERROR: CloudWatch metrics collection failed."
    exit 1
fi
