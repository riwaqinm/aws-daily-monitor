# AWS Daily Resource Monitoring & Reporting System

An AWS Cloud & DevOps portfolio project that uses Bash, AWS CLI, and jq to collect AWS resource information, retrieve CloudWatch metrics, generate daily JSON and CSV reports, and display the results through a web dashboard.

## 1. Project Overview

Companies use AWS services such as EC2, Lambda, S3, and IAM to manage their cloud infrastructure.

Manually checking these resources takes time. This project automates the collection and reporting process using Ubuntu, Bash scripting, and AWS CLI.

### Main Objectives

- Collect AWS resource information automatically.
- Monitor EC2 instances and CPU utilization.
- Collect Lambda, S3, and IAM information.
- Generate daily JSON and CSV reports.
- Display information through a web dashboard.
- Store and organize monitoring data.
- Learn practical AWS Cloud and DevOps concepts.

## 2. Technologies Used

| Technology | Purpose |
|---|---|
| AWS EC2 | Run the project on Ubuntu |
| AWS IAM Role | Secure AWS authentication |
| AWS CLI | Access AWS services |
| CloudWatch | Collect monitoring metrics |
| Amazon S3 | AWS storage and report storage |
| Ubuntu Linux | Execution environment |
| Bash | Automation scripts |
| jq | JSON processing |
| JSON / CSV | Store and export reports |
| HTML / CSS / JavaScript | Web dashboard |
| Python HTTP Server | Serve the dashboard |
| SSH | Secure remote access |
| Git / GitHub | Version control |

## 3. Project Architecture

The project follows this workflow:

```text
              AWS ACCOUNT
                   |
          EC2 / Lambda / S3 / IAM
                   |
              IAM Role
                   |
             Ubuntu EC2
                   |
                AWS CLI
                   |
           Bash Shell Scripts
                   |
          Resource Collection
                   |
              JSON Files
                   |
                  jq
                   |
             Report Scripts
                   |
             JSON and CSV
                   |
            Dashboard Data
                   |
              Web Dashboard
```

### How It Works

1. An IAM role provides secure AWS access to EC2.
2. AWS CLI communicates with AWS services.
3. Bash scripts collect resource information.
4. Raw information is saved as JSON files.
5. jq processes the collected data.
6. Reports are generated in JSON and CSV formats.
7. Dashboard data is prepared from the reports.
8. HTML, CSS, and JavaScript display the information.

## 4. Project Directory Structure

```text
aws-daily-monitor/
│
├── config/
│   └── config.env.example
│
├── dashboard/
│   ├── assets/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── dashboard.js
│   └── index.html
│
├── data/
│   └── raw/
│       ├── ec2.json
│       ├── ec2-cpu.json
│       ├── lambda.json
│       ├── s3.json
│       ├── iam-users.json
│       └── iam-roles.json
│
├── logs/
│   └── monitor.log
│
├── reports/
│   ├── archive/
│   ├── daily/
│   ├── latest.json
│   └── manifest.json
│
├── scripts/
│   ├── common.sh
│   ├── ec2.sh
│   ├── lambda.sh
│   ├── s3.sh
│   ├── iam.sh
│   ├── cloudwatch.sh
│   ├── report.sh
│   ├── dashboard-data.sh
│   ├── main.sh
│   └── email.sh
│
├── tests/
│   └── test_scripts.sh
│
├── .gitignore
├── LICENSE
└── README.md
```

*Note: The structure shows the intended project files. Some files may be placeholders or still under development.*

## 5. Script Responsibilities

| Script | Responsibility |
|---|---|
| `common.sh` | Shared paths and logging |
| `ec2.sh` | Collect EC2 instance details |
| `lambda.sh` | Collect Lambda function information |
| `s3.sh` | Collect S3 bucket information |
| `iam.sh` | Collect IAM users and roles |
| `cloudwatch.sh` | Retrieve EC2 CPU metrics |
| `report.sh` | Generate daily JSON and CSV reports |
| `dashboard-data.sh` | Prepare dashboard data |
| `main.sh` | Run the monitoring workflow |
| `email.sh` | Handle email report functionality |

### Collected Information

- **EC2:** Instance ID, state, type, availability zone, and public IP.
- **Lambda:** Function name, runtime, memory, timeout, and last modified date.
- **S3:** Bucket name and creation date.
- **IAM:** User and role information.
- **CloudWatch:** EC2 CPU utilization.

Raw data is stored in `data/raw/`.

Reports are generated in `reports/daily/`.

Dashboard files are prepared as `reports/latest.json` and `reports/manifest.json`.

## 6. AWS Authentication and Security

This project uses an IAM role attached to the EC2 instance instead of storing AWS access keys in scripts.

### Authentication Flow

```text
Ubuntu EC2
    |
    v
IAM Role
    |
    v
Temporary AWS Credentials
    |
    v
AWS CLI
    |
    v
AWS Services
```

Verify authentication:

```bash
aws sts get-caller-identity
```

Check the configured region:

```bash
aws configure get region
```

### Security Practices

- Use IAM roles for EC2 authentication.
- Apply least-privilege permissions.
- Never hardcode AWS access keys.
- Keep private SSH keys and credentials secure.
- Exclude sensitive files using `.gitignore`.
- Keep S3 buckets private and Block Public Access enabled.
- Avoid publishing real AWS inventory data.

## 7. Installation and Prerequisites

Required environment:

- AWS account and EC2 instance.
- Ubuntu Linux.
- Attached IAM role with required permissions.
- AWS CLI.
- jq.
- Python 3.
- Git.

Update Ubuntu:

```bash
sudo apt update
```

Install required basic tools:

```bash
sudo apt install -y unzip curl jq git python3
```

Install AWS CLI using the official AWS instructions:

https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html

Verify installations:

```bash
aws --version
jq --version
python3 --version
git --version
```

## 8. Running the Project

Move to the project directory:

```bash
cd ~/aws-daily-monitor
```

Give scripts execution permission:

```bash
chmod +x scripts/*.sh
```

Verify AWS access:

```bash
aws sts get-caller-identity
```

Run the collection scripts:

```bash
./scripts/ec2.sh
./scripts/lambda.sh
./scripts/s3.sh
./scripts/iam.sh
./scripts/cloudwatch.sh
```

Generate reports:

```bash
./scripts/report.sh
```

Prepare dashboard data:

```bash
./scripts/dashboard-data.sh
```

*Run resource collection before generating reports because the report scripts require the raw JSON files.*

## 9. Verify Generated Data

Use jq to inspect the collected information:

```bash
jq . data/raw/ec2.json
jq . data/raw/lambda.json
jq . data/raw/s3.json
jq . data/raw/iam-users.json
jq . data/raw/iam-roles.json
jq . data/raw/ec2-cpu.json
```

Check dashboard data:

```bash
jq . reports/latest.json
jq . reports/manifest.json
```

List generated reports:

```bash
ls -lh reports/daily/
```

## 10. Dashboard Access

The dashboard runs through a local Python HTTP server on Ubuntu EC2.

Start the server:

```bash
cd ~/aws-daily-monitor
python3 -m http.server 8080 --bind 127.0.0.1
```

From Windows PowerShell, open an SSH tunnel:

```powershell
ssh -i "YOUR_EC2_KEY.pem" -L 8080:127.0.0.1:8080 ubuntu@YOUR_EC2_PUBLIC_IP
```

Replace the key path and public IP with your actual values.

Open the dashboard in your browser:

```text
http://localhost:8080/dashboard/
```

The SSH tunnel provides secure access without exposing the Python server directly to the internet.

## 11. Logging and Troubleshooting

View recent logs:

```bash
tail -n 30 logs/monitor.log
```

Watch logs continuously:

```bash
tail -f logs/monitor.log
```

Check script permissions:

```bash
ls -l scripts/
```

Check AWS authentication:

```bash
aws sts get-caller-identity
```

Check collected files:

```bash
ls -lh data/raw/
```

If the dashboard shows old information, run the collection and report generation scripts again, then refresh the browser.

## 12. Implementation Status

The project is being developed in stages.

### Completed Setup

- Ubuntu EC2 environment.
- SSH connection.
- IAM role-based authentication.
- AWS read-only policies.
- Git and GitHub repository setup.
- Project folder structure.
- Sample JSON and CSV data.

### Application Features

The following features are part of the project implementation and must be tested before being considered complete:

- EC2, Lambda, S3, and IAM inventory collection.
- CloudWatch CPU metric collection.
- JSON and CSV report generation.
- Dashboard data generation.
- Web dashboard integration.
- Logging and error handling.

### Planned Enhancements

- Daily automated execution using Cron.
- Historical report storage in S3.
- Email notifications.
- Additional CloudWatch metrics.
- Automated testing.
- Secure dashboard deployment.

## 13. Future Improvements

Possible improvements include:

- Schedule daily monitoring at a fixed time.
- Store historical reports in a private S3 bucket.
- Send reports through Amazon SES.
- Add CloudWatch alerts and monitoring thresholds.
- Improve error handling and retry mechanisms.
- Add more automated tests.
- Improve dashboard security and deployment.

## 14. Learning Outcomes

This project provides practical experience in:

- AWS EC2 and IAM.
- AWS CLI operations.
- Linux administration.
- Bash shell scripting.
- JSON processing with jq.
- CloudWatch monitoring.
- Amazon S3.
- Automated report generation.
- Web dashboard integration.
- SSH and secure access.
- Git and GitHub.

## 15. Project Purpose

This project is developed as a hands-on AWS Cloud and DevOps learning project.

Its main purpose is to understand how AWS services, Linux automation, shell scripting, monitoring, reporting, and web dashboards work together in a practical cloud environment.
