import { renderAdminLayout } from '../admin-layout.template';

export function getResidentsViewHtml(): string {
  const contentHtml = `
    <div class="space-y-6">
      <!-- Top Action & Navigation Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 class="text-lg sm:text-xl font-bold text-[#2D3748]">All Residents Directory</h2>
          <p class="text-xs text-[#718096] mt-0.5">Complete roster of active hostel residents, room &amp; campus placements, monthly rent, and fee payment status.</p>
        </div>
        <div class="flex items-center gap-2 self-start sm:self-auto">
          <button onclick="openAddResidentModal()" class="px-4 py-2.5 rounded-xl teal-gradient text-white text-xs font-bold shadow-md hover:opacity-95 transition-opacity cursor-pointer flex items-center gap-2 active:scale-95">
            <i data-lucide="user-plus" class="w-4 h-4"></i>
            <span>+ Add Resident</span>
          </button>
          <button onclick="openModal('record-payment-modal')" class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-2">
            <i data-lucide="credit-card" class="w-4 h-4 text-teal-600"></i>
            <span>+ Record Fee</span>
          </button>
        </div>
      </div>

      <!-- 4 Summary Metric Cards -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div class="purity-card p-4 flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold text-[#A0AEC0] uppercase tracking-wider block">Total Residents</span>
            <p class="text-2xl font-extrabold text-[#2D3748] mt-0.5" id="res-stat-total">0</p>
            <span class="text-[11px] text-[#718096]" id="res-stat-hostels">Across all campuses</span>
          </div>
          <div class="w-11 h-11 rounded-xl teal-gradient flex items-center justify-center text-white shadow-md shrink-0">
            <i data-lucide="users" class="w-5 h-5"></i>
          </div>
        </div>

        <div class="purity-card p-4 flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold text-[#A0AEC0] uppercase tracking-wider block">Fees Paid</span>
            <p class="text-2xl font-extrabold text-emerald-600 mt-0.5" id="res-stat-paid">0</p>
            <span class="text-[11px] text-emerald-600 font-semibold">Cleared accounts</span>
          </div>
          <div class="w-11 h-11 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white shadow-md shrink-0">
            <i data-lucide="check-circle-2" class="w-5 h-5"></i>
          </div>
        </div>

        <div class="purity-card p-4 flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold text-[#A0AEC0] uppercase tracking-wider block">Unpaid / Pending</span>
            <p class="text-2xl font-extrabold text-rose-600 mt-0.5" id="res-stat-unpaid">0</p>
            <span class="text-[11px] text-rose-600 font-semibold">Requires follow-up</span>
          </div>
          <div class="w-11 h-11 rounded-xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-md shrink-0">
            <i data-lucide="alert-circle" class="w-5 h-5"></i>
          </div>
        </div>

        <div class="purity-card p-4 flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold text-[#A0AEC0] uppercase tracking-wider block">Monthly Rent Roll</span>
            <div class="flex items-baseline gap-0.5 mt-0.5">
              <span class="text-lg sm:text-xl font-extrabold text-[#2D3748]">₹</span>
              <span class="text-lg sm:text-xl font-extrabold text-[#2D3748]" id="res-stat-rent">0</span>
            </div>
            <span class="text-[11px] text-[#718096]">Active resident billing</span>
          </div>
          <div class="w-11 h-11 rounded-xl bg-gradient-to-tr from-slate-800 to-slate-600 flex items-center justify-center text-white shadow-md shrink-0">
            <i data-lucide="indian-rupee" class="w-5 h-5"></i>
          </div>
        </div>
      </div>

      <!-- Main Residents Directory Table Card -->
      <div class="purity-card p-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-4 border-b border-gray-100">
          <div>
            <h3 class="text-base font-bold text-[#2D3748]">Resident Roster &amp; Fee Status</h3>
            <p class="text-xs text-[#718096]">Search residents by name, room, phone, or filter by hostel campus and payment status.</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- Search -->
            <div class="relative">
              <i data-lucide="search" class="w-3.5 h-3.5 text-[#A0AEC0] absolute left-3 top-1/2 -translate-y-1/2"></i>
              <input type="text" id="res-search-input" oninput="applyResidentFilters()" placeholder="Search name, room, phone..." class="pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white text-[#2D3748] placeholder-[#A0AEC0] focus:border-[#4FD1C5] focus:outline-none w-48 sm:w-56 font-medium">
            </div>

            <!-- Hostel Filter -->
            <select id="res-hostel-filter" onchange="applyResidentFilters()" class="py-1.5 px-3 rounded-xl border border-gray-200 text-xs bg-white text-[#2D3748] font-medium cursor-pointer focus:outline-none">
              <option value="ALL">All Campuses</option>
            </select>

            <!-- Fee Filter Pills -->
            <div class="flex items-center p-0.5 rounded-xl bg-gray-100 border border-gray-200 text-xs">
              <button onclick="setFeeFilter('ALL')" class="res-filter-btn px-2.5 py-1 rounded-lg font-bold text-[11px] bg-white text-[#2D3748] shadow-2xs transition-all cursor-pointer" data-fee="ALL">All</button>
              <button onclick="setFeeFilter('PAID')" class="res-filter-btn px-2.5 py-1 rounded-lg font-semibold text-[11px] text-[#718096] hover:text-[#2D3748] transition-all cursor-pointer" data-fee="PAID">Paid</button>
              <button onclick="setFeeFilter('UNPAID')" class="res-filter-btn px-2.5 py-1 rounded-lg font-semibold text-[11px] text-[#718096] hover:text-[#2D3748] transition-all cursor-pointer" data-fee="UNPAID">Unpaid / Pending</button>
            </div>
          </div>
        </div>

        <!-- Table -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="text-[10px] font-bold uppercase tracking-wider text-[#A0AEC0] border-b border-gray-100">
                <th class="pb-3 px-3">RESIDENT</th>
                <th class="pb-3 px-3">CONTACT</th>
                <th class="pb-3 px-3">CAMPUS &amp; ROOM</th>
                <th class="pb-3 px-3">RENT &amp; CHECK-IN</th>
                <th class="pb-3 px-3">FEE STATUS</th>
                <th class="pb-3 px-3 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody id="residents-table-body" class="divide-y divide-gray-100 font-medium">
              <tr><td colspan="6" class="py-12 text-center text-[#A0AEC0]">Loading residents...</td></tr>
            </tbody>
          </table>
        </div>

        <!-- Footer Strip -->
        <div class="flex items-center justify-between pt-4 border-t border-gray-100 text-xs text-[#718096] mt-4">
          <span id="res-count-indicator">Showing all residents</span>
          <span class="text-[11px] text-slate-400">Click Profile to view guardian, ID proof, and payment history</span>
        </div>
      </div>
    </div>

    <!-- ========================================================================= -->
    <!-- MODAL: RESIDENT PROFILE DOSSIER                                           -->
    <!-- ========================================================================= -->
    <div id="resident-profile-modal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div class="purity-card max-w-xl w-full p-0 overflow-hidden shadow-2xl border border-slate-200/90 flex flex-col my-auto max-h-[92vh]">
        <div class="px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl teal-gradient text-white flex items-center justify-center font-extrabold text-sm shadow-md shrink-0" id="rp-avatar">
              NL
            </div>
            <div>
              <span class="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono" id="rp-booking-ref">RESIDENT PROFILE</span>
              <h3 class="font-extrabold text-slate-900 text-lg leading-tight" id="rp-name">Resident Name</h3>
            </div>
          </div>
          <button type="button" onclick="closeModal('resident-profile-modal')" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer" title="Close">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4 text-xs" id="rp-body">
          <!-- Populated dynamically -->
        </div>

        <div class="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0" id="rp-footer">
          <!-- Populated dynamically -->
        </div>
      </div>
    </div>

    <!-- ========================================================================= -->
    <!-- MODAL: ADD RESIDENT (NAME, PHONE, EMAIL, PARENT NUMBER, OPTIONAL ROOM)    -->
    <!-- ========================================================================= -->
    <div id="add-resident-modal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div class="purity-card max-w-lg w-full p-0 overflow-hidden shadow-2xl border border-slate-200/90 flex flex-col my-auto max-h-[92vh]">
        <div class="px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl teal-gradient text-white flex items-center justify-center shadow-md shrink-0">
              <i data-lucide="user-plus" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">RESIDENT ONBOARDING</span>
              <h3 class="font-extrabold text-slate-900 text-lg leading-tight">Add New Resident</h3>
            </div>
          </div>
          <button type="button" onclick="closeModal('add-resident-modal')" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer" title="Close">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <form id="add-resident-form" onsubmit="submitAddResident(event)" class="flex flex-col flex-1 overflow-hidden">
          <div class="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4 text-xs">
            <div>
              <label class="block text-slate-700 font-semibold mb-1">Resident Full Name <span class="text-rose-500">*</span></label>
              <input type="text" id="ar-name" required placeholder="e.g. Rahul Nair" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-slate-700 font-semibold mb-1">Phone Number <span class="text-rose-500">*</span></label>
                <input type="tel" id="ar-phone" required placeholder="+91 98765 43210" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none">
              </div>
              <div>
                <label class="block text-slate-700 font-semibold mb-1">Parent Phone Number <span class="text-rose-500">*</span></label>
                <input type="tel" id="ar-parent-phone" required placeholder="+91 98111 22334" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none">
              </div>
            </div>

            <div>
              <label class="block text-slate-700 font-semibold mb-1">Email Address <span class="text-rose-500">*</span></label>
              <input type="email" id="ar-email" required placeholder="resident@example.com" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label class="block text-slate-600 font-semibold mb-1">Assign Room (Optional)</label>
                <select id="ar-room" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:bg-white focus:border-teal-500 outline-none cursor-pointer">
                  <option value="">-- Assign Room Later --</option>
                </select>
              </div>
              <div>
                <label class="block text-slate-600 font-semibold mb-1">Initial Fee Status</label>
                <select id="ar-fee-status" class="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold focus:bg-white focus:border-teal-500 outline-none cursor-pointer">
                  <option value="UNPAID">Unpaid (Due)</option>
                  <option value="PAID">Paid (Record Rent Receipt)</option>
                </select>
              </div>
            </div>
          </div>

          <div class="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
            <button type="button" onclick="closeModal('add-resident-modal')" class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer">Cancel</button>
            <button type="submit" id="btn-submit-ar" class="px-5 py-2 rounded-xl teal-gradient text-white text-xs font-bold shadow-md hover:opacity-95 cursor-pointer flex items-center gap-1.5 active:scale-95">
              <i data-lucide="check" class="w-4 h-4"></i>
              <span>Add Resident</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;

  const extraScripts = `
    <script>
      let residentsData = [];
      let currentFeeFilter = 'ALL';

      function escapeResHtml(str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      async function fetchModuleData() {
        const spin = document.getElementById('refresh-spin');
        if (spin) spin.classList.add('animate-spin');

        try {
          const res = await fetch('/api/admin/residents/data');
          if (!res.ok) throw new Error('Failed to load residents');
          const data = await res.json();
          residentsData = Array.isArray(data.residents) ? data.residents : [];

          populateHostelFilter(residentsData);
          renderStats(data.summary || {});
          renderResidentsTable();
        } catch (err) {
          console.error('Error loading residents:', err);
        } finally {
          if (spin) spin.classList.remove('animate-spin');
          lucide.createIcons();
        }
      }

      function populateHostelFilter(list) {
        const select = document.getElementById('res-hostel-filter');
        if (!select) return;
        const current = select.value;
        const hostels = [];
        const seen = new Set();
        list.forEach(r => {
          if (r.hostelName && !seen.has(r.hostelName)) {
            seen.add(r.hostelName);
            hostels.push(r.hostelName);
          }
        });
        select.innerHTML = '<option value="ALL">All Campuses</option>' +
          hostels.map(h => '<option value="' + escapeResHtml(h) + '">' + escapeResHtml(h) + '</option>').join('');
        if (current && (current === 'ALL' || seen.has(current))) {
          select.value = current;
        }
      }

      function renderStats(summary) {
        document.getElementById('res-stat-total').innerText = summary.totalResidents ?? residentsData.length;
        document.getElementById('res-stat-paid').innerText = summary.paidCount ?? 0;
        document.getElementById('res-stat-unpaid').innerText = summary.unpaidCount ?? 0;
        document.getElementById('res-stat-rent').innerText = Number(summary.totalMonthlyRent || 0).toLocaleString('en-IN');
        document.getElementById('res-stat-hostels').innerText = 'Across ' + (summary.activeHostelsCount || 0) + ' campus(es)';
      }

      function setFeeFilter(fee) {
        currentFeeFilter = fee;
        document.querySelectorAll('.res-filter-btn').forEach(btn => {
          if (btn.getAttribute('data-fee') === fee) {
            btn.className = 'res-filter-btn px-2.5 py-1 rounded-lg font-bold text-[11px] bg-white text-[#2D3748] shadow-2xs transition-all cursor-pointer';
          } else {
            btn.className = 'res-filter-btn px-2.5 py-1 rounded-lg font-semibold text-[11px] text-[#718096] hover:text-[#2D3748] transition-all cursor-pointer';
          }
        });
        renderResidentsTable();
      }

      function applyResidentFilters() {
        renderResidentsTable();
      }

      function handleSearch(val) {
        const input = document.getElementById('res-search-input');
        if (input) input.value = val;
        renderResidentsTable();
      }

      function getFeeBadgeHtml(r) {
        if (r.feeStatus === 'PAID') {
          return '<span class="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">PAID</span>';
        }
        if (r.feeStatus === 'PENDING') {
          return '<span class="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200">PENDING</span>';
        }
        if (r.feeStatus === 'FAILED') {
          return '<span class="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">FAILED</span>';
        }
        return '<span class="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-rose-100 text-rose-800 border border-rose-200">UNPAID</span>';
      }

      function renderResidentsTable() {
        const tbody = document.getElementById('residents-table-body');
        if (!tbody) return;

        const q = (document.getElementById('res-search-input')?.value || '').trim().toLowerCase();
        const hostelFilter = document.getElementById('res-hostel-filter')?.value || 'ALL';

        const filtered = residentsData.filter(r => {
          if (currentFeeFilter === 'PAID' && r.feeStatus !== 'PAID') return false;
          if (currentFeeFilter === 'UNPAID' && r.feeStatus === 'PAID') return false;
          if (hostelFilter !== 'ALL' && r.hostelName !== hostelFilter) return false;

          if (q) {
            const hay = [r.fullName, r.email, r.phone, r.roomNumber, r.hostelName, r.bookingNumber, r.collegeOrWork]
              .filter(Boolean).join(' ').toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        document.getElementById('res-count-indicator').innerText =
          'Showing ' + filtered.length + ' of ' + residentsData.length + ' residents';

        if (filtered.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" class="py-12 text-center text-[#A0AEC0] italic bg-slate-50/50">No residents matched the filter criteria.</td></tr>';
          return;
        }

        tbody.innerHTML = filtered.map(r => {
          const initials = (r.fullName || 'NL').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
          const checkIn = r.checkInDate
            ? new Date(r.checkInDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
            : 'N/A';

          const complaintChip = r.openComplaints > 0
            ? '<span class="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold">' + r.openComplaints + ' Ticket</span>'
            : '';

          const collectBtn = r.feeStatus !== 'PAID'
            ? '<button type="button" onclick="openCollectFeeModal(\\'' + escapeResHtml(r.id) + '\\')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer">Collect</button>'
            : '';

          return '<tr class="hover:bg-gray-50/60 transition-colors">' +
            '<td class="py-3 px-3">' +
              '<div class="flex items-center gap-2.5">' +
                '<div class="w-8 h-8 rounded-xl teal-gradient flex items-center justify-center text-white text-[11px] font-bold shrink-0">' + escapeResHtml(initials) + '</div>' +
                '<div class="min-w-0">' +
                  '<p class="font-bold text-slate-900 truncate">' + escapeResHtml(r.fullName) + complaintChip + '</p>' +
                  '<p class="text-[10px] text-slate-400 truncate">' + escapeResHtml(r.collegeOrWork || r.bookingNumber || 'Resident') + '</p>' +
                '</div>' +
              '</div>' +
            '</td>' +
            '<td class="py-3 px-3">' +
              '<p class="font-semibold text-slate-800">' + escapeResHtml(r.phone) + '</p>' +
              '<p class="text-[10px] text-slate-500">Parent: ' + escapeResHtml(r.guardianPhone || 'N/A') + '</p>' +
              '<p class="text-[10px] text-slate-400 truncate max-w-[180px]">' + escapeResHtml(r.email) + '</p>' +
            '</td>' +
            '<td class="py-3 px-3">' +
              '<div class="flex items-center gap-1.5">' +
                '<span class="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-bold">' + escapeResHtml(r.roomNumber || 'Unassigned') + '</span>' +
                '<span class="text-[10px] text-slate-500">Fl ' + escapeResHtml(r.floor || '-') + '</span>' +
              '</div>' +
              '<p class="text-[10px] text-slate-400 mt-0.5 truncate max-w-[170px]">' + escapeResHtml(r.hostelName || 'Nook Living') + '</p>' +
            '</td>' +
            '<td class="py-3 px-3">' +
              '<p class="font-bold text-slate-900">₹' + Number(r.monthlyRent || 0).toLocaleString('en-IN') + '/mo</p>' +
              '<p class="text-[10px] text-slate-400">In: ' + checkIn + '</p>' +
            '</td>' +
            '<td class="py-3 px-3">' +
              getFeeBadgeHtml(r) +
              (r.feeStatus === 'PAID'
                ? '<p class="text-[10px] text-emerald-700 font-semibold mt-0.5">₹' + Number(r.totalPaid || 0).toLocaleString('en-IN') + ' paid</p>'
                : '<p class="text-[10px] text-rose-600 font-semibold mt-0.5">₹' + Number(r.pendingAmount || r.monthlyRent || 0).toLocaleString('en-IN') + ' due</p>') +
            '</td>' +
            '<td class="py-3 px-3 text-right">' +
              '<div class="flex items-center justify-end gap-1.5">' +
                collectBtn +
                '<button type="button" onclick="openResidentProfile(\\'' + escapeResHtml(r.id) + '\\')" class="px-3 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold transition-all cursor-pointer">Profile</button>' +
              '</div>' +
            '</td>' +
          '</tr>';
        }).join('');

        lucide.createIcons();
      }

      function openCollectFeeModal(residentId) {
        const r = residentsData.find(x => x.id === residentId);
        if (!r) return;
        document.getElementById('pay-name').value = r.fullName || '';
        document.getElementById('pay-email').value = r.email || '';
        document.getElementById('pay-amount').value = r.pendingAmount || r.monthlyRent || 8500;
        openModal('record-payment-modal');
      }

      function openResidentProfile(residentId) {
        const r = residentsData.find(x => x.id === residentId);
        if (!r) return;

        const initials = (r.fullName || 'NL').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
        document.getElementById('rp-avatar').innerText = initials;
        document.getElementById('rp-booking-ref').innerText = (r.bookingNumber || 'RESIDENT') + ' • ' + (r.roomNumber || 'UNASSIGNED');
        document.getElementById('rp-name').innerText = r.fullName;

        const checkIn = r.checkInDate
          ? new Date(r.checkInDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
          : 'Not recorded';

        document.getElementById('rp-body').innerHTML =
          '<div class="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">Hostel Campus</span><p class="font-bold text-slate-900 mt-0.5">' + escapeResHtml(r.hostelName || 'Nook Living') + '</p></div>' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">Room &amp; Bed</span><p class="font-bold text-slate-900 mt-0.5">' + escapeResHtml(r.roomNumber || 'Unassigned') + ' (Floor ' + escapeResHtml(r.floor || '-') + ', ' + escapeResHtml(r.wing || '-') + ' Wing)</p></div>' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">Phone &amp; Email</span><p class="font-semibold text-slate-800 mt-0.5">' + escapeResHtml(r.phone) + '</p><p class="text-[11px] text-slate-500">' + escapeResHtml(r.email) + '</p></div>' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">Check-in &amp; Tenure</span><p class="font-semibold text-slate-800 mt-0.5">' + checkIn + '</p><p class="text-[11px] text-slate-500">' + (r.tenureMonths || 1) + ' month(s)</p></div>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">College / Workplace</span><p class="font-semibold text-slate-800 mt-0.5">' + escapeResHtml(r.collegeOrWork || 'Not specified') + '</p></div>' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">ID Verification</span><p class="font-semibold text-slate-800 mt-0.5">' + escapeResHtml(r.idProofType || 'ID') + ': ' + escapeResHtml(r.idProofNumber || 'N/A') + '</p></div>' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">Guardian Contact</span><p class="font-semibold text-slate-800 mt-0.5">' + escapeResHtml(r.guardianName || 'N/A') + '</p><p class="text-[11px] text-slate-500">' + escapeResHtml(r.guardianPhone || '') + '</p></div>' +
            '<div><span class="text-[10px] font-bold uppercase text-slate-400 block">Permanent Address</span><p class="font-semibold text-slate-800 mt-0.5">' + escapeResHtml(r.address || 'Not provided') + '</p></div>' +
          '</div>' +
          '<div class="p-3.5 rounded-2xl border ' + (r.feeStatus === 'PAID' ? 'bg-emerald-50/50 border-emerald-200' : 'bg-rose-50/50 border-rose-200') + ' flex items-center justify-between">' +
            '<div>' +
              '<span class="text-[10px] font-bold uppercase text-slate-500 block">Fee Ledger Summary</span>' +
              '<p class="font-bold text-slate-900 mt-0.5">Rent: ₹' + Number(r.monthlyRent || 0).toLocaleString('en-IN') + '/mo • Deposit: ₹' + Number(r.securityDeposit || 0).toLocaleString('en-IN') + '</p>' +
              '<p class="text-[11px] text-slate-600 mt-0.5">' + (r.feeStatus === 'PAID' ? 'Total collected: ₹' + Number(r.totalPaid || 0).toLocaleString('en-IN') : 'Outstanding / Pending: ₹' + Number(r.pendingAmount || r.monthlyRent || 0).toLocaleString('en-IN')) + '</p>' +
            '</div>' +
            getFeeBadgeHtml(r) +
          '</div>';

        document.getElementById('rp-footer').innerHTML =
          '<a href="/admin/billing" class="text-xs font-bold text-teal-700 hover:underline no-underline">Open Billing Ledger &rarr;</a>' +
          '<div class="flex items-center gap-2">' +
            (r.feeStatus !== 'PAID'
              ? '<button type="button" onclick="closeModal(\\'resident-profile-modal\\'); openCollectFeeModal(\\'' + escapeResHtml(r.id) + '\\')" class="px-4 py-2 rounded-xl teal-gradient text-white text-xs font-bold cursor-pointer">Record Fee Payment</button>'
              : '') +
            '<button type="button" onclick="closeModal(\\'resident-profile-modal\\')" class="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs cursor-pointer">Close</button>' +
          '</div>';

        openModal('resident-profile-modal');
        lucide.createIcons();
      }

      async function openAddResidentModal() {
        const form = document.getElementById('add-resident-form');
        if (form) form.reset();

        const roomSel = document.getElementById('ar-room');
        if (roomSel) {
          roomSel.innerHTML = '<option value="">-- Assign Room Later --</option>';
          try {
            const rooms = await fetch('/api/rooms?vacantOnly=true').then(r => r.json());
            if (Array.isArray(rooms)) {
              rooms.forEach(rm => {
                const opt = document.createElement('option');
                opt.value = rm.id;
                opt.textContent = rm.roomNumber + ' - ' + (rm.hostel?.name || 'Nook Living') + ' (₹' + Number(rm.priceMonthly || 0).toLocaleString('en-IN') + '/mo)';
                roomSel.appendChild(opt);
              });
            }
          } catch (e) {}
        }

        openModal('add-resident-modal');
        lucide.createIcons();
      }

      async function submitAddResident(e) {
        e.preventDefault();
        const btn = document.getElementById('btn-submit-ar');
        if (btn) btn.disabled = true;

        const payload = {
          fullName: document.getElementById('ar-name').value.trim(),
          phone: document.getElementById('ar-phone').value.trim(),
          guardianPhone: document.getElementById('ar-parent-phone').value.trim(),
          email: document.getElementById('ar-email').value.trim(),
          roomId: document.getElementById('ar-room').value || undefined,
          feeStatus: document.getElementById('ar-fee-status').value
        };

        try {
          const res = await fetch('/api/admin/residents/data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.message || 'Failed to add resident');

          showToast('Resident added successfully');
          closeModal('add-resident-modal');
          await fetchModuleData();
        } catch (err) {
          alert('Error: ' + err.message);
        } finally {
          if (btn) btn.disabled = false;
        }
      }

      window.addEventListener('DOMContentLoaded', fetchModuleData);
    </script>
  `;

  return renderAdminLayout({
    activeRoute: 'residents',
    pageTitle: 'All Residents',
    breadcrumb: 'All Residents',
    contentHtml,
    extraScripts,
  });
}
