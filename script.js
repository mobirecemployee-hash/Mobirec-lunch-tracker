/* script.js - handles index, employee, and admin pages
   Simple localStorage-based system
*/

// ---------- Configuration ----------
const ALLOWED_MINUTES = 20; // allowed lunch minutes

// ---------- Utilities ----------
function nowISO(){ return new Date().toISOString(); }
function fmtTime(iso){
  if(!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString();
}
function minutesBetween(startIso, endIso){
  if(!startIso || !endIso) return 0;
  const a = new Date(startIso).getTime();
  const b = new Date(endIso).getTime();
  return Math.round((b - a) / 60000);
}
function uid(){ return 'id-'+Math.random().toString(36).slice(2,9); }

// Data model in localStorage
// storage key: lunchData
// structure: { employees: [{mobile,name,empId,photoDataURL}], records: [{id, empMobile, out, in, outPhoto, inPhoto, fine}] }
function loadData(){
  const raw = localStorage.getItem('lunchData');
  if(raw) return JSON.parse(raw);
  // seed with one sample employee
  const samplePhoto = sampleImageDataURL();
  const sample = {
    employees: [
      {mobile:'9876543210', name:'Asha Sharma', empId:'EMP001', photo: samplePhoto},
      {mobile:'9123456780', name:'Rahul Kumar', empId:'EMP002', photo: samplePhoto}
    ],
    records: []
  };
  localStorage.setItem('lunchData', JSON.stringify(sample));
  return sample;
}
function saveData(data){ localStorage.setItem('lunchData', JSON.stringify(data)); }

// small SVG placeholder as dataURL
function sampleImageDataURL(){
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'>
  <rect width='100%' height='100%' fill='#e8f0ff'/>
  <text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' fill='#2463d6' font-size='20'>EMP</text>
  </svg>`;
  return 'data:image/svg+xml;base64,'+btoa(svg);
}

// ---------- Index page functions ----------
function initIndexPage(){
  const sendOtpBtn = document.getElementById('sendOtpBtn');
  const loginBtn = document.getElementById('loginBtn');
  const otpSection = document.getElementById('otpSection');
  const mobileInput = document.getElementById('mobile');
  const otpInput = document.getElementById('otpInput');

  sendOtpBtn.addEventListener('click',()=>{
    const m = mobileInput.value.trim();
    if(!m){ alert('Enter mobile number'); return; }
    // check registered
    const data = loadData();
    const exists = data.employees.some(e=>e.mobile===m);
    if(!exists){ if(!confirm('Mobile not registered. Register as new employee?')) return;
      // register basic employee
      const name = prompt('Enter employee name (for demo)') || 'New Employee';
      const empId = 'EMP'+(Math.floor(Math.random()*900)+100);
      data.employees.push({mobile:m,name,empId,photo:sampleImageDataURL()});
      saveData(data);
      alert('Registered. Proceed to OTP.');
    }
    // simulate OTP
    otpSection.style.display='block';
    otpInput.value='1234';
    alert('OTP simulated as 1234 (enter to login).');
  });

  loginBtn.addEventListener('click',()=>{
    const m = mobileInput.value.trim();
    const otp = otpInput.value.trim();
    if(otp !== '1234'){ alert('Wrong OTP (demo uses 1234)'); return; }
    // set session
    sessionStorage.setItem('employeeMobile', m);
    // go to employee dashboard
    location.href = 'employee.html';
  });
}

// ---------- Employee page ----------
function initEmployeePage(){
  // ensure logged-in
  const empMobile = sessionStorage.getItem('employeeMobile');
  if(!empMobile){ alert('Not logged in. Redirecting to login.'); location.href='index.html'; return; }

  const data = loadData();
  const emp = data.employees.find(e=>e.mobile===empMobile);
  if(!emp){ alert('Employee not found.'); location.href='index.html'; return; }

  document.getElementById('empName').innerText = emp.name;
  document.getElementById('empId').innerText = emp.empId;
  document.getElementById('profilePic').src = emp.photo;
  document.getElementById('empWelcome').innerText = `Logged in as ${emp.name}`;

  const outBtn = document.getElementById('outBtn');
  const inBtn = document.getElementById('inBtn');
  const signoutBtn = document.getElementById('signoutBtn');
  const lastRecordDiv = document.getElementById('lastRecord');

  // camera setup
  const video = document.getElementById('video');
  const canvas = document.getElementById('canvas');
  let stream = null;
  navigator.mediaDevices && navigator.mediaDevices.getUserMedia({video:true})
    .then(s => { stream = s; video.srcObject = s; })
    .catch(()=> { console.log('Camera not allowed or not available'); });

  function capturePhoto(){
    try{
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    }catch(e){
      // fallback to employee stored photo
      return emp.photo;
    }
  }

  function refreshRecords(){
    const fresh = loadData();
    const today = new Date().toISOString().slice(0,10);
    const recs = fresh.records.filter(r => r.empMobile === empMobile && (r.out||r.in) && ( (r.out && r.out.slice(0,10)===today) || (r.in && r.in.slice(0,10)===today) ) );
    const tbody = document.getElementById('recordsBody');
    tbody.innerHTML='';
    if(recs.length===0){ lastRecordDiv.innerText='No record today.'; return; }
    // show latest
    const latest = recs[recs.length-1];
    lastRecordDiv.innerHTML = `
      Out: ${fmtTime(latest.out)}<br>
      In: ${fmtTime(latest.in)}<br>
      Total: ${latest.out && latest.in ? minutesBetween(latest.out, latest.in)+' mins' : '-'}
    `;
    // table
    recs.forEach(r=>{
      const tr = document.createElement('tr');
      const totalM = r.out && r.in ? minutesBetween(r.out, r.in) : '-';
      const status = (typeof totalM === 'number' && totalM > ALLOWED_MINUTES) ? `<span class="status over">Time Exceeded</span>` : `<span class="status ok">OK</span>`;
      tr.innerHTML = `<td>${emp.name}</td>
        <td>${r.out ? fmtTime(r.out) : '-'}</td>
        <td>${r.in ? fmtTime(r.in) : '-'}</td>
        <td>${r.out && r.in ? totalM+' mins' : '-'}</td>
        <td>${r.out && r.in ? status : '-'}</td>`;
      tbody.appendChild(tr);
    });
  }

  outBtn.addEventListener('click', ()=>{
    // create new record with out time and photo
    const d = loadData();
    const photo = capturePhoto();
    const newRec = {id:uid(), empMobile, out:nowISO(), in:null, outPhoto:photo, inPhoto:null, fine:0};
    d.records.push(newRec);
    saveData(d);
    alert('Out time saved.');
    refreshRecords();
  });

  inBtn.addEventListener('click', ()=>{
    const d = loadData();
    // find latest record for emp without in time
    const rec = [...d.records].reverse().find(r => r.empMobile===empMobile && !r.in);
    if(!rec){ alert('No OUT record found. Please press Lunch OUT first.'); return; }
    rec.in = nowISO();
    rec.inPhoto = capturePhoto();
    saveData(d);
    const total = minutesBetween(rec.out, rec.in);
    if(total > ALLOWED_MINUTES) alert(`You exceeded allowed time by ${total - ALLOWED_MINUTES} minutes.`);
    else alert('In time saved. Good!');

    refreshRecords();
  });

  signoutBtn.addEventListener('click', ()=>{
    sessionStorage.removeItem('employeeMobile');
    if(stream){ stream.getTracks().forEach(t=>t.stop()); }
    location.href='index.html';
  });

  // initial
  refreshRecords();
  // refresh periodically (simple)
  setInterval(refreshRecords, 5000);
}

// ---------- Admin page ----------
function initAdminPage(){
  const passInput = document.getElementById('adminPass');
  const adminLoginBtn = document.getElementById('adminLoginBtn');
  const adminArea = document.getElementById('adminArea');
  const loginCard = document.getElementById('loginCard');
  const adminMsg = document.getElementById('adminMsg');

  adminLoginBtn.addEventListener('click', ()=>{
    const pass = passInput.value.trim();
    if(pass !== 'admin123'){ adminMsg.innerText = 'Wrong password'; return; }
    // show admin
    loginCard.style.display='none';
    adminArea.style.display='block';
    renderAdminTable();
  });

  function renderAdminTable(){
    const data = loadData();
    const tbody = document.getElementById('adminBody');
    tbody.innerHTML='';
    // show all records sorted by date desc
    const sorted = data.records.slice().sort((a,b)=> (b.out||b.in||'') > (a.out||a.in||'') ? 1 : -1);
    if(sorted.length===0){
      tbody.innerHTML = '<tr><td colspan="8">No records available.</td></tr>';
      return;
    }
    sorted.forEach(r=>{
      const emp = data.employees.find(e=>e.mobile===r.empMobile) || {name:'Unknown', photo:sampleImageDataURL()};
      const totalM = r.out && r.in ? minutesBetween(r.out, r.in) : '-';
      const extra = (typeof totalM === 'number' && totalM > ALLOWED_MINUTES) ? (totalM - ALLOWED_MINUTES) : 0;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${emp.name} <div class="small">${emp.empId} / ${r.empMobile}</div></td>
        <td><img src="${r.outPhoto||emp.photo}" style="width:80px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #ddd"/></td>
        <td>${fmtTime(r.out)}</td>
        <td>${fmtTime(r.in)}</td>
        <td>${r.out && r.in ? totalM+' mins' : '-'}</td>
        <td>${extra}</td>
        <td><input value="${r.fine||0}" data-id="${r.id}" class="input fineInput" style="width:80px"/></td>
        <td><button data-id="${r.id}" class="saveFineBtn">Save</button></td>
      `;
      tbody.appendChild(tr);
    });

    // wire save buttons
    document.querySelectorAll('.saveFineBtn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const id = btn.getAttribute('data-id');
        const val = document.querySelector(`.fineInput[data-id="${id}"]`).value;
        const d = loadData();
        const rec = d.records.find(rr=>rr.id===id);
        if(rec){ rec.fine = Number(val) || 0; saveData(d); alert('Fine saved'); renderAdminTable(); }
      });
    });
  }

  document.getElementById('exportBtn').addEventListener('click', ()=>{
    const d = loadData();
    // create a simple HTML table export
    let html = `<html><head><meta charset="utf-8"><title>Lunch Report</title><style>table{border-collapse:collapse}td,th{border:1px solid #666;padding:6px}</style></head><body><h2>Lunch Report</h2><table><thead><tr><th>Employee</th><th>Mobile</th><th>Out Time</th><th>In Time</th><th>Total (mins)</th><th>Extra (mins)</th><th>Fine</th></tr></thead><tbody>`;
    d.records.forEach(r=>{
      const emp = d.employees.find(e=>e.mobile===r.empMobile) || {};
      const totalM = r.out && r.in ? minutesBetween(r.out, r.in) : '-';
      const extra = (typeof totalM === 'number' && totalM > ALLOWED_MINUTES) ? (totalM - ALLOWED_MINUTES) : 0;
      html+=`<tr>
        <td>${emp.name||'Unknown'}</td>
        <td>${r.empMobile}</td>
        <td>${fmtTime(r.out)}</td>
        <td>${fmtTime(r.in)}</td>
        <td>${totalM}</td>
        <td>${extra}</td>
        <td>${r.fine||0}</td>
      </tr>`;
    });
    html += '</tbody></table></body></html>';
    const blob = new Blob([html], {type:'text/html'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lunch-report.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  document.getElementById('clearBtn').addEventListener('click', ()=>{
    if(!confirm('Clear all records? This cannot be undone.')) return;
    const d = loadData();
    d.records = [];
    saveData(d);
    renderAdminTable();
  });

  // initial render if already logged in (rare)
  if(adminArea.style.display !== 'none') renderAdminTable();
}

// ---------- End of script ----------

