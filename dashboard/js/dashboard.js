/* aws-daily-monitor/dashboard/js/dashboard.js */
(function () {
  'use strict';

  const TIMEZONE = 'Asia/Colombo';
  const AUTO_REFRESH_MS = 5 * 60 * 1000;

  const SECTION_LABELS = {
    overview: 'Overview',
    ec2: 'EC2 Instances',
    cloudwatch: 'CloudWatch Monitoring',
    lambda: 'Lambda Functions',
    s3: 'S3 Storage',
    iam: 'IAM Resources',
    reports: 'Reports',
    logs: 'System Logs',
    settings: 'Settings',
  };

  const state = {
    activeSection: 'overview',
    report: null,
    manifest: null,
    logs: [],
    logsMissing: true,
    loadError: null,
    loading: false,
    basePrefix: '../',
    dataSourceLabel: 'No report loaded',
    isCustomUpload: false,
    lastFetchedAt: null,
    ec2Search: '',
    ec2StateFilter: 'all',
    ec2SortKey: 'InstanceId',
    ec2SortAsc: true,
    lambdaSearch: '',
    s3Search: '',
    iamSearch: '',
    logsSearch: '',
    logsLevel: 'ALL',
    staleHours: Number(localStorage.getItem('awsMonitorStaleHours') || '26'),
    autoRefresh: localStorage.getItem('awsMonitorAutoRefresh') !== 'false',
    theme: localStorage.getItem('awsMonitorTheme') || 'light',
    chartInstance: null,
    autoRefreshTimer: null,
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearEl(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatColombo(isoStr) {
    if (!isoStr) return 'Unavailable';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    return (
      new Intl.DateTimeFormat('en-GB', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(d) + ' IST'
    );
  }

  function formatColomboShort(isoStr) {
    if (!isoStr) return 'N/A';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: TIMEZONE,
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  }

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  function resolveRelativePath(relFromRoot, prefix) {
    const clean = String(relFromRoot || '').replace(/^\.?\//, '');
    return `${prefix || state.basePrefix}${clean}`;
  }

  async function tryFetchJson(url) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.status === 404) {
        return { status: 'missing' };
      }
      if (!res.ok) {
        return { status: 'invalid', error: `HTTP ${res.status} loading ${url}` };
      }
      const text = await res.text();
      const trimmed = text.trim();
      if (!trimmed) {
        return { status: 'missing' };
      }
      if (
        trimmed.startsWith('<!doctype') ||
        trimmed.startsWith('<html') ||
        trimmed.startsWith('<!DOCTYPE')
      ) {
        return { status: 'missing' };
      }
      try {
        return { status: 'ok', data: JSON.parse(trimmed) };
      } catch (err) {
        return {
          status: 'invalid',
          error: `Malformed JSON in ${url}: ${err && err.message ? err.message : 'Parse error'}`,
        };
      }
    } catch (_) {
      return { status: 'missing' };
    }
  }

  function flattenEc2Raw(ec2Field) {
    if (!ec2Field) return [];
    if (Array.isArray(ec2Field)) {
      const out = [];
      ec2Field.forEach((item) => {
        if (Array.isArray(item) && item.length > 0 && Array.isArray(item[0])) {
          out.push(...item);
        } else if (Array.isArray(item) && item.length === 0) {
          // empty reservation
        } else {
          out.push(item);
        }
      });
      return out;
    }
    if (typeof ec2Field === 'object') {
      if (Array.isArray(ec2Field.Instances)) return ec2Field.Instances;
      if (Array.isArray(ec2Field.Reservations)) {
        const out = [];
        ec2Field.Reservations.forEach((res) => {
          if (Array.isArray(res)) out.push(...res);
          else if (res && Array.isArray(res.Instances)) out.push(...res.Instances);
        });
        return out;
      }
    }
    return [];
  }

  function normalizeReport(raw) {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Report JSON is empty or malformed.');
    }

    // EC2: positional arrays [InstanceId, State, InstanceType, AvailabilityZone, PublicIpAddress] or objects
    const rawInstances = flattenEc2Raw(raw.ec2 !== undefined ? raw.ec2 : raw.ec2_instances);
    const instances = rawInstances
      .filter((inst) => inst !== null && inst !== undefined)
      .map((inst) => {
        if (Array.isArray(inst)) {
          return {
            InstanceId: String(inst[0] ?? 'unknown'),
            Name: '—',
            State: String(inst[1] ?? 'unknown').toLowerCase(),
            InstanceType: String(inst[2] ?? 'unknown'),
            AvailabilityZone: String(inst[3] ?? 'unknown'),
            PublicIpAddress: inst[4] ? String(inst[4]) : null,
          };
        }
        const stateName = String(
          (inst.State && inst.State.Name) || inst.State || inst.state || 'unknown'
        ).toLowerCase();
        let nameTag = inst.Name || inst.name || null;
        if (!nameTag && Array.isArray(inst.Tags)) {
          const found = inst.Tags.find((t) => t && t.Key === 'Name');
          if (found) nameTag = found.Value;
        }
        return {
          InstanceId: String(inst.InstanceId || inst.instance_id || 'unknown'),
          Name: nameTag ? String(nameTag) : '—',
          State: stateName,
          InstanceType: String(inst.InstanceType || inst.instance_type || 'unknown'),
          AvailabilityZone: String(
            (inst.Placement && inst.Placement.AvailabilityZone) ||
              inst.AvailabilityZone ||
              inst.availability_zone ||
              'unknown'
          ),
          PublicIpAddress: inst.PublicIpAddress || inst.public_ip || null,
        };
      });

    // CloudWatch: AWS get-metric-statistics Datapoints
    const rawDatapoints =
      raw.cloudwatch && Array.isArray(raw.cloudwatch.Datapoints)
        ? raw.cloudwatch.Datapoints
        : Array.isArray(raw.cloudwatch)
        ? raw.cloudwatch
        : Array.isArray(raw.cloudwatch_datapoints)
        ? raw.cloudwatch_datapoints
        : [];

    const datapoints = rawDatapoints
      .filter((dp) => dp && dp.Timestamp)
      .map((dp) => ({
        Timestamp: String(dp.Timestamp),
        Average: typeof dp.Average === 'number' ? dp.Average : null,
        Maximum: typeof dp.Maximum === 'number' ? dp.Maximum : null,
        Unit: String(dp.Unit || 'Percent'),
      }))
      .sort((a, b) => new Date(a.Timestamp).getTime() - new Date(b.Timestamp).getTime());

    // Lambda: positional arrays [FunctionName, Runtime, LastModified, MemorySize, Timeout] or objects
    const rawLambda =
      raw.lambda && Array.isArray(raw.lambda.Functions)
        ? raw.lambda.Functions
        : Array.isArray(raw.lambda)
        ? raw.lambda
        : Array.isArray(raw.lambda_functions)
        ? raw.lambda_functions
        : [];

    const functions = rawLambda
      .filter((fn) => fn !== null && fn !== undefined)
      .map((fn) => {
        if (Array.isArray(fn)) {
          return {
            FunctionName: String(fn[0] ?? 'unknown'),
            Runtime: String(fn[1] ?? 'unknown'),
            LastModified: fn[2] ? String(fn[2]) : null,
            MemorySize: typeof fn[3] === 'number' ? fn[3] : fn[3] != null ? Number(fn[3]) : null,
            Timeout: typeof fn[4] === 'number' ? fn[4] : fn[4] != null ? Number(fn[4]) : null,
          };
        }
        return {
          FunctionName: String(fn.FunctionName || fn.function_name || 'unknown'),
          Runtime: String(fn.Runtime || fn.runtime || 'unknown'),
          LastModified: fn.LastModified || fn.last_modified || null,
          MemorySize: typeof fn.MemorySize === 'number' ? fn.MemorySize : fn.memory_size ?? null,
          Timeout: typeof fn.Timeout === 'number' ? fn.Timeout : fn.timeout ?? null,
        };
      });

    // S3: positional arrays [BucketName, CreationDate] or objects
    const rawBuckets =
      raw.s3 && Array.isArray(raw.s3.Buckets)
        ? raw.s3.Buckets
        : Array.isArray(raw.s3)
        ? raw.s3
        : Array.isArray(raw.s3_buckets)
        ? raw.s3_buckets
        : [];

    const buckets = rawBuckets
      .filter((b) => b !== null && b !== undefined)
      .map((b) => {
        if (Array.isArray(b)) {
          return {
            Name: String(b[0] ?? 'unknown'),
            CreationDate: b[1] ? String(b[1]) : null,
          };
        }
        return {
          Name: String(b.Name || b.BucketName || b.name || b.bucket_name || 'unknown'),
          CreationDate: b.CreationDate || b.creation_date || null,
        };
      });

    // IAM Users: positional arrays [UserName, CreateDate, PasswordLastUsed] or objects
    const rawUsers =
      raw.iam && Array.isArray(raw.iam.users)
        ? raw.iam.users
        : raw.iam && Array.isArray(raw.iam.Users)
        ? raw.iam.Users
        : Array.isArray(raw.iam_users)
        ? raw.iam_users
        : [];

    const iamUsers = rawUsers
      .filter((u) => u !== null && u !== undefined)
      .map((u) => {
        if (Array.isArray(u)) {
          return {
            UserName: String(u[0] ?? 'unknown'),
            CreateDate: u[1] ? String(u[1]) : null,
            PasswordLastUsed: u[2] ? String(u[2]) : null,
          };
        }
        return {
          UserName: String(u.UserName || u.user_name || 'unknown'),
          CreateDate: u.CreateDate || u.create_date || null,
          PasswordLastUsed: u.PasswordLastUsed || u.password_last_used || null,
        };
      });

    // IAM Roles: positional arrays [RoleName, CreateDate, ARN] or objects
    const rawRoles =
      raw.iam && Array.isArray(raw.iam.roles)
        ? raw.iam.roles
        : raw.iam && Array.isArray(raw.iam.Roles)
        ? raw.iam.Roles
        : Array.isArray(raw.iam_roles)
        ? raw.iam_roles
        : [];

    const iamRoles = rawRoles
      .filter((r) => r !== null && r !== undefined)
      .map((r) => {
        if (Array.isArray(r)) {
          return {
            RoleName: String(r[0] ?? 'unknown'),
            CreateDate: r[1] ? String(r[1]) : null,
            Arn: r[2] ? String(r[2]) : null,
          };
        }
        return {
          RoleName: String(r.RoleName || r.role_name || 'unknown'),
          CreateDate: r.CreateDate || r.create_date || null,
          Arn: r.Arn || r.ARN || r.arn || null,
        };
      });

    const meta = raw.metadata || {};

    return {
      metadata: {
        report_date: meta.report_date || raw.report_date || null,
        generated_at: meta.generated_at || raw.generated_at || null,
        region: String(meta.region || raw.region || 'Unavailable'),
        collection_status: String(meta.collection_status || 'collected'),
      },
      counts: {
        ec2Total: instances.length,
        ec2Running: instances.filter((i) => i.State === 'running').length,
        ec2Stopped: instances.filter((i) => i.State === 'stopped').length,
        ec2Terminated: instances.filter((i) => i.State === 'terminated').length,
        lambdaTotal: functions.length,
        s3Total: buckets.length,
        iamUsersTotal: iamUsers.length,
        iamRolesTotal: iamRoles.length,
      },
      instances,
      cloudwatch: {
        InstanceId: (raw.cloudwatch && raw.cloudwatch.InstanceId) || raw.cloudwatch_instance_id || null,
        Period: raw.cloudwatch && typeof raw.cloudwatch.Period === 'number' ? raw.cloudwatch.Period : null,
        Datapoints: datapoints,
      },
      functions,
      buckets,
      iamUsers,
      iamRoles,
    };
  }

  function parseLogText(text) {
    return text
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((line) => {
        const match = line.match(/^(\S+)\s+\[([A-Z]+)\]\s+\[([^\]]+)\]\s+(.*)$/);
        if (match) {
          return {
            timestamp: match[1],
            level: match[2],
            source: match[3],
            message: match[4],
          };
        }
        return {
          timestamp: '',
          level: 'INFO',
          source: 'monitor',
          message: line,
        };
      })
      .reverse();
  }

  function evaluateCollectionStatus() {
    if (state.loadError) {
      return {
        label: 'Data unavailable',
        tone: 'red',
        detail: state.loadError,
      };
    }

    if (!state.report) {
      return {
        label: 'Waiting for first report',
        tone: 'grey',
        detail: 'No AWS data available yet. Waiting for the first monitoring report.',
      };
    }

    if (state.logs.some((l) => l.level === 'ERROR')) {
      return {
        label: 'Collection failed',
        tone: 'red',
        detail: 'Error entries detected in logs/monitor.log.',
      };
    }

    const genAt = state.report.metadata.generated_at;
    if (genAt) {
      const ageHours = (Date.now() - new Date(genAt).getTime()) / (1000 * 60 * 60);
      if (!Number.isNaN(ageHours) && ageHours > state.staleHours) {
        return {
          label: 'Old/stale report',
          tone: 'amber',
          detail: `Report is ${Math.floor(ageHours)} hours old (threshold: ${state.staleHours}h).`,
        };
      }
    }

    const c = state.report.counts;
    const totalResources = c.ec2Total + c.lambdaTotal + c.s3Total + c.iamUsersTotal + c.iamRolesTotal;
    if (totalResources === 0) {
      return {
        label: 'No resources found',
        tone: 'grey',
        detail: 'Report loaded cleanly, and 0 AWS resources were present in this account.',
      };
    }

    return {
      label: 'Data successfully collected',
      tone: 'green',
      detail: `Verified ${totalResources} total resources across EC2, Lambda, S3, and IAM.`,
    };
  }

  async function loadAllData() {
    if (state.isCustomUpload) {
      renderAll();
      return;
    }

    state.loading = true;
    state.loadError = null;
    renderBanner();

    let detectedPrefix = '../';
    let manifestData = null;

    for (const prefix of ['../', './']) {
      const mOutcome = await tryFetchJson(`${prefix}reports/manifest.json`);
      if (mOutcome.status === 'ok' && mOutcome.data && typeof mOutcome.data === 'object') {
        manifestData = mOutcome.data;
        detectedPrefix = prefix;
        break;
      }
    }
    state.manifest = manifestData;

    const candidates = [];
    if (manifestData && manifestData.latest_feed) {
      candidates.push({ prefix: detectedPrefix, url: resolveRelativePath(manifestData.latest_feed, detectedPrefix) });
    }
    if (manifestData && manifestData.latest_json) {
      candidates.push({ prefix: detectedPrefix, url: resolveRelativePath(manifestData.latest_json, detectedPrefix) });
    }
    candidates.push({ prefix: '../', url: '../reports/latest.json' });
    candidates.push({ prefix: './', url: './reports/latest.json' });

    const seen = new Set();
    let loadedReport = null;
    let loadedLabel = 'No report loaded';
    let invalidError = null;

    for (const item of candidates) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);

      const res = await tryFetchJson(item.url);
      if (res.status === 'ok') {
        try {
          loadedReport = normalizeReport(res.data);
          state.basePrefix = item.prefix;
          loadedLabel = item.url;
          invalidError = null;
          break;
        } catch (err) {
          invalidError = err && err.message ? err.message : 'Invalid report JSON structure.';
        }
      } else if (res.status === 'invalid') {
        invalidError = res.error;
      }
    }

    state.report = loadedReport;
    state.dataSourceLabel = loadedLabel;
    state.loadError = loadedReport ? null : invalidError;
    state.lastFetchedAt = loadedReport ? new Date().toISOString() : null;

    // Load monitor.log if accessible (silently stay empty on static hosting without logs)
    let logLoaded = false;
    for (const prefix of [state.basePrefix, '../', './']) {
      try {
        const logRes = await fetch(`${prefix}logs/monitor.log`, { cache: 'no-store' });
        if (logRes.ok) {
          const txt = await logRes.text();
          const trimmed = txt.trim();
          if (
            trimmed &&
            !trimmed.startsWith('<!doctype') &&
            !trimmed.startsWith('<html') &&
            !trimmed.startsWith('<!DOCTYPE')
          ) {
            state.logs = parseLogText(txt);
            state.logsMissing = false;
            logLoaded = true;
            break;
          }
        }
      } catch (_) {
        // ignore missing log
      }
    }
    if (!logLoaded) {
      state.logs = [];
      state.logsMissing = true;
    }

    state.loading = false;
    renderAll();
  }

  function renderBanner() {
    const banner = document.getElementById('status-banner');
    clearEl(banner);
    if (state.loading) {
      banner.className = 'status-banner';
      banner.appendChild(el('span', null, 'Checking for AWS monitoring report data...'));
      return;
    }
    if (state.loadError) {
      banner.className = 'status-banner error';
      banner.appendChild(el('strong', null, 'Report Parse Error: '));
      banner.appendChild(el('span', null, state.loadError));
      return;
    }
    const status = evaluateCollectionStatus();
    if (status.tone === 'amber') {
      banner.className = 'status-banner warning';
      banner.appendChild(el('span', null, `${status.label}: ${status.detail}`));
      return;
    }
    banner.className = 'status-banner hidden';
  }

  function renderOverview() {
    const subtitle = document.getElementById('overview-subtitle');
    const freshnessMeta = document.getElementById('freshness-meta');
    const kpiGrid = document.getElementById('kpi-grid');
    const statusList = document.getElementById('system-status-list');
    const cwSummary = document.getElementById('overview-cw-summary');

    clearEl(freshnessMeta);
    clearEl(kpiGrid);
    clearEl(statusList);
    clearEl(cwSummary);

    const r = state.report;
    const c = r ? r.counts : null;

    if (!r) {
      subtitle.textContent = 'No AWS data available yet. Waiting for the first monitoring report.';
    } else {
      subtitle.textContent = `Report Date ${r.metadata.report_date || 'Unknown'} · Region ${r.metadata.region}`;
      freshnessMeta.appendChild(el('span', null, `Generated: ${formatColombo(r.metadata.generated_at)}`));
    }

    const cards = [
      {
        label: 'Total EC2 Instances',
        value: c ? String(c.ec2Total) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.ec2Total > 0 ? 'Inventory collected' : 'No instances',
        tone: !c ? 'grey' : c.ec2Total > 0 ? 'green' : 'grey',
      },
      {
        label: 'Running Instances',
        value: c ? String(c.ec2Running) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.ec2Running > 0 ? 'Running' : 'None active',
        tone: !c ? 'grey' : c.ec2Running > 0 ? 'green' : 'grey',
      },
      {
        label: 'Stopped Instances',
        value: c ? String(c.ec2Stopped) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.ec2Stopped > 0 ? 'Stopped' : 'None stopped',
        tone: !c ? 'grey' : c.ec2Stopped > 0 ? 'amber' : 'grey',
      },
      {
        label: 'Terminated Instances',
        value: c ? String(c.ec2Terminated) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.ec2Terminated > 0 ? 'Terminated' : 'None terminated',
        tone: 'grey',
      },
      {
        label: 'Lambda Functions',
        value: c ? String(c.lambdaTotal) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.lambdaTotal > 0 ? 'Active catalog' : '0 functions',
        tone: !c ? 'grey' : c.lambdaTotal > 0 ? 'green' : 'grey',
      },
      {
        label: 'S3 Buckets',
        value: c ? String(c.s3Total) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.s3Total > 0 ? 'Buckets present' : '0 buckets',
        tone: !c ? 'grey' : c.s3Total > 0 ? 'green' : 'grey',
      },
      {
        label: 'IAM Users',
        value: c ? String(c.iamUsersTotal) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.iamUsersTotal > 0 ? 'Audited' : '0 users',
        tone: !c ? 'grey' : c.iamUsersTotal > 0 ? 'green' : 'grey',
      },
      {
        label: 'IAM Roles',
        value: c ? String(c.iamRolesTotal) : 'No Data',
        stateText: !c ? 'Waiting for report' : c.iamRolesTotal > 0 ? 'Audited' : '0 roles',
        tone: !c ? 'grey' : c.iamRolesTotal > 0 ? 'green' : 'grey',
      },
    ];

    cards.forEach((card) => {
      const box = el('div', 'kpi-card');
      const top = el('div', 'kpi-top');
      top.appendChild(el('span', 'kpi-label', card.label));
      box.appendChild(top);
      const valEl = el('div', 'kpi-value', card.value);
      if (!c) valEl.style.fontSize = '20px';
      box.appendChild(valEl);
      box.appendChild(el('div', `kpi-state state-${card.tone}`, card.stateText));
      kpiGrid.appendChild(box);
    });

    const collection = evaluateCollectionStatus();
    const rows = [
      ['Collection Status', collection.label, `state-${collection.tone}`],
      ['Last Report Generated', r ? formatColombo(r.metadata.generated_at) : 'No report generated yet', ''],
      ['Dashboard Data Source', state.dataSourceLabel, ''],
      ['Browser Fetch Time', state.lastFetchedAt ? formatColombo(state.lastFetchedAt) : 'Not loaded', ''],
      ['Log Feed Status', state.logsMissing ? 'No log entries available yet' : `${state.logs.length} log entries loaded`, state.logsMissing ? 'state-grey' : 'state-green'],
    ];

    rows.forEach(([k, v, cls]) => {
      const row = el('div', 'status-row');
      row.appendChild(el('span', 'status-row-key', k));
      row.appendChild(el('span', `status-row-val ${cls}`, v));
      statusList.appendChild(row);
    });

    const dps = r ? r.cloudwatch.Datapoints.filter((d) => typeof d.Average === 'number') : [];
    if (!r || dps.length === 0) {
      const emptyBox = el('div', 'empty-state', 'CloudWatch metrics are not available yet.');
      emptyBox.style.gridColumn = '1 / -1';
      emptyBox.style.padding = '24px 12px';
      cwSummary.appendChild(emptyBox);
    } else {
      const avg = dps.reduce((sum, d) => sum + d.Average, 0) / dps.length;
      const peak = Math.max(...dps.map((d) => (typeof d.Maximum === 'number' ? d.Maximum : d.Average)));
      [
        ['Average CPU', `${avg.toFixed(1)}%`],
        ['Highest Datapoint', `${peak.toFixed(1)}%`],
        ['Datapoints', String(dps.length)],
      ].forEach(([lbl, val]) => {
        const s = el('div', 'cw-mini-stat');
        s.appendChild(el('div', 'cw-mini-label', lbl));
        s.appendChild(el('div', 'cw-mini-num', val));
        cwSummary.appendChild(s);
      });
    }
  }

  function renderEc2() {
    const tbody = document.getElementById('ec2-tbody');
    const empty = document.getElementById('ec2-empty');
    clearEl(tbody);

    if (!state.report) {
      empty.textContent = 'No AWS data available yet. Waiting for the first monitoring report.';
      empty.classList.remove('hidden');
      return;
    }

    if (state.report.instances.length === 0) {
      empty.textContent = 'No EC2 instances found.';
      empty.classList.remove('hidden');
      return;
    }

    const q = state.ec2Search.trim().toLowerCase();
    let list = state.report.instances.filter((inst) => {
      if (state.ec2StateFilter !== 'all' && inst.State !== state.ec2StateFilter) return false;
      if (!q) return true;
      return [inst.InstanceId, inst.Name, inst.InstanceType, inst.AvailabilityZone, inst.PublicIpAddress || '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    list = list.slice().sort((a, b) => {
      const va = String(a[state.ec2SortKey] || '');
      const vb = String(b[state.ec2SortKey] || '');
      return state.ec2SortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    });

    if (list.length === 0) {
      empty.textContent = 'No EC2 instances match your search or state filter.';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    list.forEach((inst) => {
      const tr = el('tr');
      tr.appendChild(el('td', 'mono', inst.InstanceId));
      tr.appendChild(el('td', null, inst.Name));
      const stateTd = el('td');
      const badgeClass =
        inst.State === 'running'
          ? 'running'
          : inst.State === 'stopped'
          ? 'stopped'
          : inst.State === 'terminated'
          ? 'terminated'
          : 'unknown';
      stateTd.appendChild(el('span', `state-badge ${badgeClass}`, inst.State));
      tr.appendChild(stateTd);
      tr.appendChild(el('td', 'mono', inst.InstanceType));
      tr.appendChild(el('td', 'mono', inst.AvailabilityZone));
      tr.appendChild(el('td', 'mono', inst.PublicIpAddress || '—'));
      tbody.appendChild(tr);
    });
  }

  function renderCloudWatch() {
    const grid = document.getElementById('cw-metrics-grid');
    const tbody = document.getElementById('cw-tbody');
    const empty = document.getElementById('cw-empty');
    const chartContainer = document.getElementById('cw-chart-container');
    const caption = document.getElementById('cw-chart-caption');

    clearEl(grid);
    clearEl(tbody);

    const cw = state.report ? state.report.cloudwatch : { Datapoints: [] };
    const dps = cw.Datapoints || [];
    const numericDps = dps.filter((d) => typeof d.Average === 'number');

    const avgText = !state.report
      ? 'No Data'
      : numericDps.length > 0
      ? `${(numericDps.reduce((s, d) => s + d.Average, 0) / numericDps.length).toFixed(2)}%`
      : 'No Data';

    const maxVal =
      numericDps.length > 0
        ? Math.max(...numericDps.map((d) => (typeof d.Maximum === 'number' ? d.Maximum : d.Average)))
        : null;
    const maxText = !state.report ? 'No Data' : maxVal !== null ? `${maxVal.toFixed(2)}%` : 'No Data';

    const stats = [
      ['Average CPU (%)', avgText, !state.report ? 'Waiting for report' : numericDps.length > 0 ? 'Historical mean' : 'No datapoints'],
      ['Highest CPU Datapoint (%)', maxText, !state.report ? 'Waiting for report' : maxVal !== null && maxVal > 80 ? 'High load spike' : numericDps.length > 0 ? 'Peak recorded' : 'No datapoints'],
      ['Available Datapoints', state.report ? String(dps.length) : 'No Data', !state.report ? 'Waiting for report' : dps.length > 0 ? 'Sorted UTC → Asia/Colombo' : 'Empty dataset'],
      ['Monitored Instance', (state.report && cw.InstanceId) ? cw.InstanceId : 'No Data', !state.report ? 'Waiting for report' : cw.Period ? `Period: ${cw.Period}s` : 'Historical snapshot'],
    ];

    stats.forEach(([label, val, sub]) => {
      const card = el('div', 'kpi-card');
      card.appendChild(el('div', 'kpi-label', label));
      const valEl = el('div', 'kpi-value', val);
      if (val === 'No Data') valEl.style.fontSize = '20px';
      card.appendChild(valEl);
      card.appendChild(el('div', 'kpi-state state-grey', sub));
      grid.appendChild(card);
    });

    if (cw.InstanceId) {
      caption.textContent = `Historical CPU Utilization (%) for ${cw.InstanceId} · Sorted chronologically in Asia/Colombo (UTC+05:30)`;
    } else {
      caption.textContent = 'Historical datapoints sorted chronologically in Asia/Colombo (UTC+05:30)';
    }

    if (dps.length === 0) {
      chartContainer.classList.add('hidden');
      empty.textContent = 'CloudWatch metrics are not available yet.';
      empty.classList.remove('hidden');
      if (state.chartInstance) {
        state.chartInstance.destroy();
        state.chartInstance = null;
      }
      return;
    }

    chartContainer.classList.remove('hidden');
    empty.classList.add('hidden');

    dps.forEach((dp) => {
      const tr = el('tr');
      tr.appendChild(el('td', 'mono', formatColombo(dp.Timestamp)));
      tr.appendChild(el('td', 'mono', dp.Timestamp));
      tr.appendChild(el('td', 'num', dp.Average !== null ? `${dp.Average.toFixed(2)}%` : '—'));
      tr.appendChild(el('td', 'num', dp.Maximum !== null ? `${dp.Maximum.toFixed(2)}%` : '—'));
      tbody.appendChild(tr);
    });

    if (typeof window.Chart !== 'function') return;

    const canvas = document.getElementById('cw-cpu-chart');
    const isDark = state.theme === 'dark';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
    const textColor = isDark ? '#94a3b8' : '#475569';
    const lineColor = isDark ? '#38bdf8' : '#0284c7';
    const maxLineColor = isDark ? '#fbbf24' : '#d97706';

    if (state.chartInstance) {
      state.chartInstance.destroy();
    }

    state.chartInstance = new window.Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: dps.map((d) => formatColomboShort(d.Timestamp)),
        datasets: [
          {
            label: 'Average CPU (%)',
            data: dps.map((d) => d.Average),
            borderColor: lineColor,
            backgroundColor: isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.10)',
            borderWidth: 2,
            fill: true,
            tension: 0.25,
            pointRadius: 3,
          },
          {
            label: 'Maximum CPU (%)',
            data: dps.map((d) => d.Maximum),
            borderColor: maxLineColor,
            borderDash: [5, 4],
            borderWidth: 1.5,
            fill: false,
            tension: 0.25,
            pointRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { labels: { color: textColor } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y !== null ? ctx.parsed.y.toFixed(2) + '%' : 'N/A'}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: textColor, maxRotation: 0 },
            grid: { color: gridColor },
          },
          y: {
            min: 0,
            suggestedMax: 100,
            ticks: {
              color: textColor,
              callback: (v) => `${v}%`,
            },
            grid: { color: gridColor },
          },
        },
      },
    });
  }

  function renderLambda() {
    const tbody = document.getElementById('lambda-tbody');
    const empty = document.getElementById('lambda-empty');
    const sub = document.getElementById('lambda-subtitle');
    clearEl(tbody);

    if (!state.report) {
      sub.textContent = 'No AWS data available yet.';
      empty.textContent = 'No AWS data available yet. Waiting for the first monitoring report.';
      empty.classList.remove('hidden');
      return;
    }

    const fns = state.report.functions;
    sub.textContent = `Total Lambda functions: ${fns.length}`;

    if (fns.length === 0) {
      empty.textContent = 'No Lambda functions found.';
      empty.classList.remove('hidden');
      return;
    }

    const q = state.lambdaSearch.trim().toLowerCase();
    const filtered = fns.filter((f) =>
      !q || `${f.FunctionName} ${f.Runtime}`.toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      empty.textContent = 'No Lambda functions match your search filter.';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    filtered.forEach((fn) => {
      const tr = el('tr');
      tr.appendChild(el('td', 'mono', fn.FunctionName));
      tr.appendChild(el('td', 'mono', fn.Runtime));
      tr.appendChild(el('td', 'mono', formatColombo(fn.LastModified)));
      tr.appendChild(el('td', 'num', fn.MemorySize !== null ? `${fn.MemorySize}` : '—'));
      tr.appendChild(el('td', 'num', fn.Timeout !== null ? `${fn.Timeout}` : '—'));
      tbody.appendChild(tr);
    });
  }

  function renderS3() {
    const tbody = document.getElementById('s3-tbody');
    const empty = document.getElementById('s3-empty');
    const sub = document.getElementById('s3-subtitle');
    clearEl(tbody);

    if (!state.report) {
      sub.textContent = 'No AWS data available yet.';
      empty.textContent = 'No AWS data available yet. Waiting for the first monitoring report.';
      empty.classList.remove('hidden');
      return;
    }

    const buckets = state.report.buckets;
    sub.textContent = `Total S3 buckets: ${buckets.length}`;

    if (buckets.length === 0) {
      empty.textContent = 'No S3 buckets found.';
      empty.classList.remove('hidden');
      return;
    }

    const q = state.s3Search.trim().toLowerCase();
    const filtered = buckets.filter((b) => !q || b.Name.toLowerCase().includes(q));

    if (filtered.length === 0) {
      empty.textContent = 'No S3 buckets match your search filter.';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    filtered.forEach((b) => {
      const tr = el('tr');
      tr.appendChild(el('td', 'mono', b.Name));
      tr.appendChild(el('td', 'mono', formatColombo(b.CreationDate)));
      tr.appendChild(el('td', 'mono', b.CreationDate || 'Unavailable'));
      tbody.appendChild(tr);
    });
  }

  function renderIam() {
    const metricsGrid = document.getElementById('iam-metrics-grid');
    const usersTbody = document.getElementById('iam-users-tbody');
    const rolesTbody = document.getElementById('iam-roles-tbody');
    const usersEmpty = document.getElementById('iam-users-empty');
    const rolesEmpty = document.getElementById('iam-roles-empty');

    clearEl(metricsGrid);
    clearEl(usersTbody);
    clearEl(rolesTbody);

    const users = state.report ? state.report.iamUsers : [];
    const roles = state.report ? state.report.iamRoles : [];

    [
      ['Total IAM Users', state.report ? String(users.length) : 'No Data'],
      ['Total IAM Roles', state.report ? String(roles.length) : 'No Data'],
    ].forEach(([lbl, val]) => {
      const card = el('div', 'kpi-card');
      card.appendChild(el('div', 'kpi-label', lbl));
      const valEl = el('div', 'kpi-value', val);
      if (val === 'No Data') valEl.style.fontSize = '20px';
      card.appendChild(valEl);
      metricsGrid.appendChild(card);
    });

    const q = state.iamSearch.trim().toLowerCase();
    const fUsers = users.filter((u) => !q || u.UserName.toLowerCase().includes(q));
    const fRoles = roles.filter((r) => !q || r.RoleName.toLowerCase().includes(q));

    if (!state.report) {
      usersEmpty.textContent = 'No AWS data available yet.';
      usersEmpty.classList.remove('hidden');
      rolesEmpty.textContent = 'No AWS data available yet.';
      rolesEmpty.classList.remove('hidden');
      return;
    }

    if (fUsers.length === 0) {
      usersEmpty.textContent = users.length === 0 ? 'No IAM users found.' : 'No IAM users match search.';
      usersEmpty.classList.remove('hidden');
    } else {
      usersEmpty.classList.add('hidden');
      fUsers.forEach((u) => {
        const tr = el('tr');
        tr.appendChild(el('td', 'mono', u.UserName));
        tr.appendChild(el('td', 'mono', formatColombo(u.CreateDate)));
        usersTbody.appendChild(tr);
      });
    }

    if (fRoles.length === 0) {
      rolesEmpty.textContent = roles.length === 0 ? 'No IAM roles found.' : 'No IAM roles match search.';
      rolesEmpty.classList.remove('hidden');
    } else {
      rolesEmpty.classList.add('hidden');
      fRoles.forEach((r) => {
        const tr = el('tr');
        tr.appendChild(el('td', 'mono', r.RoleName));
        tr.appendChild(el('td', 'mono', formatColombo(r.CreateDate)));
        rolesTbody.appendChild(tr);
      });
    }
  }

  function renderReports() {
    const tbody = document.getElementById('reports-tbody');
    const empty = document.getElementById('reports-empty');
    clearEl(tbody);

    let entries = [];
    if (state.manifest && Array.isArray(state.manifest.reports) && state.manifest.reports.length > 0) {
      entries = state.manifest.reports;
    } else if (state.report && state.report.metadata.report_date && !state.isCustomUpload) {
      const d = state.report.metadata.report_date;
      entries = [
        {
          date: d,
          json_path: `reports/daily/daily-report-${d}.json`,
          csv_path: `reports/daily/daily-report-${d}.csv`,
          generated_at: state.report.metadata.generated_at,
          size_bytes: null,
        },
      ];
    }

    if (entries.length === 0) {
      empty.textContent = 'Waiting for the first monitoring report.';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    entries.forEach((entry) => {
      const tr = el('tr');
      tr.appendChild(el('td', 'mono', entry.date));
      tr.appendChild(el('td', 'mono', formatColombo(entry.generated_at)));
      tr.appendChild(el('td', 'num', formatBytes(entry.size_bytes)));

      const jsonTd = el('td');
      if (entry.json_path) {
        const a = el('a', 'btn btn-secondary', `daily-report-${entry.date}.json`);
        a.href = resolveRelativePath(entry.json_path, state.basePrefix);
        a.download = `daily-report-${entry.date}.json`;
        jsonTd.appendChild(a);
      } else {
        jsonTd.appendChild(el('span', 'section-subtitle', 'Unavailable'));
      }
      tr.appendChild(jsonTd);

      const csvTd = el('td');
      if (entry.csv_path) {
        const a = el('a', 'btn btn-secondary', `daily-report-${entry.date}.csv`);
        a.href = resolveRelativePath(entry.csv_path, state.basePrefix);
        a.download = `daily-report-${entry.date}.csv`;
        csvTd.appendChild(a);
      } else {
        csvTd.appendChild(el('span', 'section-subtitle', 'Unavailable'));
      }
      tr.appendChild(csvTd);

      tbody.appendChild(tr);
    });
  }

  function renderLogs() {
    const tbody = document.getElementById('logs-tbody');
    const empty = document.getElementById('logs-empty');
    clearEl(tbody);

    if (state.logsMissing || state.logs.length === 0) {
      empty.textContent = 'No log entries available yet.';
      empty.classList.remove('hidden');
      return;
    }

    const q = state.logsSearch.trim().toLowerCase();
    const filtered = state.logs.filter((l) => {
      if (state.logsLevel !== 'ALL' && l.level !== state.logsLevel) return false;
      if (!q) return true;
      return `${l.timestamp} ${l.level} ${l.source} ${l.message}`.toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
      empty.textContent = 'No log entries match your filter.';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    filtered.forEach((l) => {
      const tr = el('tr');
      tr.appendChild(el('td', 'mono', l.timestamp ? formatColombo(l.timestamp) : '—'));
      const lvlTd = el('td');
      const cls = l.level === 'ERROR' ? 'error' : l.level === 'WARN' ? 'warn' : 'info';
      lvlTd.appendChild(el('span', `state-badge ${cls}`, l.level));
      tr.appendChild(lvlTd);
      tr.appendChild(el('td', 'mono', l.source));
      tr.appendChild(el('td', null, l.message));
      tbody.appendChild(tr);
    });
  }

  function renderMetaAndSettings() {
    const sbMeta = document.getElementById('sidebar-report-meta');
    if (state.report && state.report.metadata.report_date) {
      sbMeta.textContent = `Report: ${state.report.metadata.report_date}`;
    } else {
      sbMeta.textContent = 'Waiting for first report';
    }

    const sourceSummary = document.getElementById('data-source-summary');
    clearEl(sourceSummary);
    sourceSummary.textContent = `Active feed: ${state.dataSourceLabel}`;
  }

  function renderAll() {
    renderBanner();
    renderOverview();
    renderEc2();
    renderCloudWatch();
    renderLambda();
    renderS3();
    renderIam();
    renderReports();
    renderLogs();
    renderMetaAndSettings();
  }

  function switchSection(sectionId) {
    if (!SECTION_LABELS[sectionId]) return;
    state.activeSection = sectionId;

    document.querySelectorAll('.page-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `section-${sectionId}`);
    });
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === sectionId);
    });
    document.getElementById('page-title').textContent = SECTION_LABELS[sectionId];

    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');

    if (sectionId === 'cloudwatch') {
      renderCloudWatch();
    }
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('awsMonitorTheme', state.theme);
    document.getElementById('theme-toggle-label').textContent =
      state.theme === 'dark' ? 'Light Theme' : 'Dark Theme';
    if (state.report) renderCloudWatch();
  }

  function setupAutoRefresh() {
    if (state.autoRefreshTimer) {
      clearInterval(state.autoRefreshTimer);
      state.autoRefreshTimer = null;
    }
    if (state.autoRefresh) {
      state.autoRefreshTimer = setInterval(() => {
        if (!state.isCustomUpload) loadAllData();
      }, AUTO_REFRESH_MS);
    }
  }

  function initEvents() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });

    document.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.jump));
    });

    document.getElementById('sidebar-open-btn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebar-backdrop').classList.add('open');
    });

    const closeDrawer = () => {
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebar-backdrop').classList.remove('open');
    };
    document.getElementById('sidebar-close-btn').addEventListener('click', closeDrawer);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeDrawer);

    document.getElementById('refresh-btn').addEventListener('click', () => {
      state.isCustomUpload = false;
      loadAllData();
    });

    const toggleTheme = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);
    document.getElementById('settings-theme-btn').addEventListener('click', toggleTheme);

    document.getElementById('ec2-search').addEventListener('input', (e) => {
      state.ec2Search = e.target.value;
      renderEc2();
    });

    document.querySelectorAll('[data-ec2-state]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ec2StateFilter = btn.dataset.ec2State;
        document.querySelectorAll('[data-ec2-state]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        renderEc2();
      });
    });

    document.querySelectorAll('.sort-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.sort;
        if (state.ec2SortKey === key) {
          state.ec2SortAsc = !state.ec2SortAsc;
        } else {
          state.ec2SortKey = key;
          state.ec2SortAsc = true;
        }
        renderEc2();
      });
    });

    document.getElementById('lambda-search').addEventListener('input', (e) => {
      state.lambdaSearch = e.target.value;
      renderLambda();
    });

    document.getElementById('s3-search').addEventListener('input', (e) => {
      state.s3Search = e.target.value;
      renderS3();
    });

    document.getElementById('iam-search').addEventListener('input', (e) => {
      state.iamSearch = e.target.value;
      renderIam();
    });

    document.getElementById('logs-search').addEventListener('input', (e) => {
      state.logsSearch = e.target.value;
      renderLogs();
    });

    document.querySelectorAll('[data-log-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.logsLevel = btn.dataset.logLevel;
        document.querySelectorAll('[data-log-level]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        renderLogs();
      });
    });

    const autoCb = document.getElementById('auto-refresh-checkbox');
    const autoText = document.getElementById('auto-refresh-text');
    autoCb.checked = state.autoRefresh;
    autoText.textContent = state.autoRefresh ? 'Enabled' : 'Disabled';
    autoCb.addEventListener('change', (e) => {
      state.autoRefresh = e.target.checked;
      localStorage.setItem('awsMonitorAutoRefresh', String(state.autoRefresh));
      autoText.textContent = state.autoRefresh ? 'Enabled' : 'Disabled';
      setupAutoRefresh();
    });

    const staleSelect = document.getElementById('stale-hours-select');
    staleSelect.value = String(state.staleHours);
    staleSelect.addEventListener('change', (e) => {
      state.staleHours = Number(e.target.value) || 26;
      localStorage.setItem('awsMonitorStaleHours', String(state.staleHours));
      renderAll();
    });

    document.getElementById('custom-json-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          state.report = normalizeReport(parsed);
          state.isCustomUpload = true;
          state.loadError = null;
          state.dataSourceLabel = `Local file: ${file.name}`;
          renderAll();
          switchSection('overview');
        } catch (err) {
          state.loadError = `Invalid JSON file (${file.name}): ${err.message}`;
          renderBanner();
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('reset-feed-btn').addEventListener('click', () => {
      state.isCustomUpload = false;
      document.getElementById('custom-json-input').value = '';
      loadAllData();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(state.theme);
    initEvents();
    setupAutoRefresh();
    loadAllData();
  });
})();
