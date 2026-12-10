
#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RAW_DIR="$PROJECT_DIR/data/raw"
DAILY_DIR="$PROJECT_DIR/reports/daily"
REPORT_DIR="$PROJECT_DIR/reports"

LATEST_DAILY=$(find "$DAILY_DIR" -maxdepth 1 -name 'daily-report-*.json' -type f | sort | tail -n 1)

if [[ -z "$LATEST_DAILY" ]]; then
    echo "ERROR: No daily JSON report found."
    exit 1
fi

mkdir -p "$REPORT_DIR"

TEMP_FILE="$REPORT_DIR/latest.json.tmp"
MANIFEST_TEMP="$REPORT_DIR/manifest.json.tmp"

jq \
  --slurpfile ec2 "$RAW_DIR/ec2.json" \
  --slurpfile lambda "$RAW_DIR/lambda.json" \
  --slurpfile s3 "$RAW_DIR/s3.json" \
  --slurpfile users "$RAW_DIR/iam-users.json" \
  --slurpfile roles "$RAW_DIR/iam-roles.json" \
  '
  {
    report_date: .report_date,
    generated_at: (now | todate),
    region: "us-east-1",

    ec2: [
      $ec2[0][] |
      {
        instance_id: .[0],
        state: .[1],
        instance_type: .[2],
        availability_zone: .[3],
        public_ip: .[4]
      }
    ],

    lambda: [
      $lambda[0][] |
      {
        function_name: .[0],
        runtime: .[1],
        last_modified: .[2],
        memory_size: .[3],
        timeout: .[4]
      }
    ],

    s3: [
      $s3[0][] |
      {
        bucket_name: .[0],
        creation_date: .[1]
      }
    ],

    iam: {
      users: [
        $users[0][] |
        {
          username: .[0],
          created_at: .[1],
          password_last_used: .[2]
        }
      ],
      roles: [
        $roles[0][] |
        {
          role_name: .[0],
          created_at: .[1],
          arn: .[2]
        }
      ]
    },

    cloudwatch: .cloudwatch
  }
  ' "$LATEST_DAILY" > "$TEMP_FILE"

mv "$TEMP_FILE" "$REPORT_DIR/latest.json"

jq -n \
  --arg date "$(jq -r '.report_date' "$REPORT_DIR/latest.json")" \
  --arg generated "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{
    latest_date: $date,
    latest_json: "latest.json",
    latest_feed: "latest.json",
    reports: [
      {
        date: $date,
        json_path: ("daily/" + "daily-report-" + $date + ".json"),
        csv_path: ("daily/" + "daily-report-" + $date + ".csv"),
        generated_at: $generated
      }
    ]
  }' > "$MANIFEST_TEMP"

mv "$MANIFEST_TEMP" "$REPORT_DIR/manifest.json"

echo "Dashboard data generated successfully."
echo "Latest report: $REPORT_DIR/latest.json"
echo "Manifest: $REPORT_DIR/manifest.json"
