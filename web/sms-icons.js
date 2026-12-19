/* School Management System – line icons (one stroke weight, drawn on a 24 px grid).
 * Used for the module list, the dashboard tiles and the sign-in pages. Look only: no logic here. */
(function () {
  function ic(d) {
    return '<svg class="smsIc" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
  }
  window.SMS_IC = {
    mark: ic('<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11.2V15c0 1.4 2.5 2.6 5.5 2.6s5.5-1.2 5.5-2.6v-3.8"/><path d="M21.5 9v5"/>'),
    home: ic('<path d="M4 11.2 12 4l8 7.2V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>'),
    adm: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.2 2.7-5.4 6-5.4s6 2.2 6 5.4"/><path d="M18.5 7.5v6M15.5 10.5h6"/>'),
    school: ic('<path d="M3 20.5h18"/><path d="M5 20.5V10l7-4.5 7 4.5v10.5"/><path d="M10 20.5V16h4v4.5"/><path d="M9 11.5h1.5M13.5 11.5H15"/>'),
    exams: ic('<path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v4h4"/><path d="m9 14 2 2 4-4.5"/>'),
    att: ic('<rect x="4" y="5" width="16" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="m9 15.5 2 2 4-4"/>'),
    tt: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    leave: ic('<path d="M12 3.5a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9z"/><path d="M12 12.5V19a2 2 0 0 0 4 0"/>'),
    pay: ic('<circle cx="12" cy="12" r="8.5"/><path d="M9 8h6M9 11h6"/><path d="M9 8h2.2a2.9 2.9 0 0 1 0 5.8H9l4.5 3.7"/>'),
    docs: ic('<path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
    msgs: ic('<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    fees: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    lib: ic('<path d="M6 3h11a1 1 0 0 1 1 1v16H7.5A2.5 2.5 0 0 1 5 17.5V4a1 1 0 0 1 1-1z"/><path d="M5 17.5A2.5 2.5 0 0 1 7.5 15H18"/><path d="M9 7.5h5"/>'),
    rep: ic('<path d="M4 20h16"/><path d="M7 20v-7M12 20V6M17 20v-10"/>'),
    set: ic('<path d="M4 7h9.5M18.5 7H20M4 17h1.5M10.5 17H20"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
    out: ic('<path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="m10 8-4 4 4 4M6 12h9"/>'),
    warn: ic('<path d="M12 4.5 21 19.5H3z"/><path d="M12 10.5v4M12 17v.01"/>'),
    file: ic('<path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v4h4"/>'),
    lock: ic('<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    menu: ic('<path d="M4 7.5h16M4 12h16M4 16.5h16"/>'),
    search: ic('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>'),
    side: ic('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>'),
    help: ic('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.9"/><path d="M12 16.6v.01"/>'),
    pulse: ic('<path d="M3 12h4l2.5-6 4 12 2.5-6h5"/>'),
    user: ic('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>'),
    close: ic('<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>')
  };
})();
