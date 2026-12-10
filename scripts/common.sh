#!/bin/bash

# Project root directory
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Log directory
LOG_DIR="$PROJECT_DIR/logs"

# Log file
LOG_FILE="$LOG_DIR/monitor.log"

# Create logs directory
mkdir -p "$LOG_DIR"

# Logging function
log_message() {
    local message="$1"
    local timestamp

    timestamp=$(date '+%Y-%m-%d %H:%M:%S')

    echo "[$timestamp] $message" | tee -a "$LOG_FILE"
}
