export const subscriptionFormStyles = `
.cms-form.subscription-cms-form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; padding:1.25rem; border:1px solid #dce2f0; border-radius:28px; background:linear-gradient(145deg,#eef1fa,#f8f9fd); }
.cms-form.subscription-cms-form::before { content:'إدارة صفحة الاشتراك'; grid-column:1/-1; display:flex; align-items:center; min-height:72px; padding:0 1.5rem; border-radius:20px; color:#fff; background:linear-gradient(115deg,#101d38 0%,#263b67 52%,#6b4ce8 100%); box-shadow:0 16px 28px rgba(28,42,78,.2); font-size:1.2rem; font-weight:950; letter-spacing:-.3px; }
.cms-section { position:relative; overflow:hidden; padding:1.35rem; border:1px solid #e5e9f3; border-radius:20px; background:linear-gradient(145deg,#fff 0%,#fbfcff 100%); box-shadow:0 10px 26px rgba(36,47,85,.055); }
.cms-section::before { content:''; position:absolute; inset:0 0 auto; height:3px; background:linear-gradient(90deg,#6d4aff,#a96cff); opacity:.9; }
.cms-section-title { margin-bottom:1.2rem; padding:0 0 .85rem; border-bottom:1px solid #edf0f6; color:#172033; font-size:1rem; letter-spacing:-.15px; }
.cms-section-title::before { content:''; width:9px; height:9px; flex:0 0 9px; border-radius:50%; background:#6d4aff; box-shadow:0 0 0 5px #6d4aff16; }
.cms-section--collapsible { padding:0; }
.subscription-cms-form > .cms-section--collapsible { min-width:0; }
.subscription-cms-form > .cms-section--schedule,.subscription-cms-form > .cms-section--vodafone { grid-column:1/-1; }
.subscription-cms-form > .cms-section--collapsible[open] { grid-column:1/-1; }
.cms-section--collapsible { order:10; }
.cms-section--schedule { order:7; }
.cms-section--vodafone { order:6; }
.cms-section--collapsible > .cms-section-title { display:flex; align-items:center; gap:.7rem; margin:0; padding:1.05rem 1.25rem; border:0; border-radius:17px; color:#fff; background:linear-gradient(110deg,#172642,#3d3b87 58%,#694ce8); cursor:pointer; list-style:none; user-select:none; box-shadow:0 10px 20px rgba(32,42,78,.18); transition:background .2s,color .2s,transform .2s; }
.cms-section--collapsible > .cms-section-title::before { display:grid; place-items:center; width:27px; height:27px; border:1px solid #ffffff35; border-radius:9px; color:#fff; background:#ffffff18; box-shadow:none; content:'✦'; font-size:.72rem; }
.cms-section--collapsible > .cms-section-title::-webkit-details-marker { display:none; }
.cms-section--collapsible > .cms-section-title::after { content:'⌄'; display:grid; place-items:center; width:26px; height:26px; margin-inline-start:auto; border-radius:8px; color:#fff; background:#ffffff1c; font-size:1.1rem; font-weight:900; line-height:1; transition:transform .2s,background .2s; }
.cms-section--collapsible > .cms-section-title:hover { transform:translateY(-1px); }
.cms-section--collapsible[open] > .cms-section-title { border-bottom:1px solid #edf0f6; border-radius:17px 17px 12px 12px; background:linear-gradient(110deg,#2b3c68,#5b43c9); color:#fff; }
.cms-section--collapsible[open] > .cms-section-title::after { transform:rotate(180deg); background:#ffffff35; }
.cms-section--collapsible > :not(summary) { margin-inline:1.35rem; }
.cms-section--collapsible > :last-child { margin-bottom:1.35rem; }
.cms-subsection { padding:1rem; border:1px solid #e8ebf3; border-radius:15px; background:#f8f9fd; }
.cms-subsection-title { margin:0 0 .8rem; color:#5540c9; font-size:.86rem; font-weight:900; }
.cms-help { color:#748097; line-height:1.8; }
.cms-field { gap:.45rem; }
.cms-label { color:#54617a; font-size:.76rem; font-weight:900; }
.cms-input,.cms-textarea,.cms-select { min-height:44px; box-sizing:border-box; border-color:#dfe4ee; border-radius:11px; background:#fff; transition:border-color .2s,box-shadow .2s,transform .2s; }
.cms-input:hover,.cms-textarea:hover,.cms-select:hover { border-color:#c9c1ff; }
.cms-input:focus,.cms-textarea:focus,.cms-select:focus { border-color:#7555ff; box-shadow:0 0 0 4px #6d4aff14; transform:translateY(-1px); }
.cms-toggle-wrap { min-height:48px; padding:.55rem .8rem; border:1px solid #e3e7f0; border-radius:13px; background:#fff; }
.cms-toggle-label { color:#2e3a53; font-size:.86rem; font-weight:900; }
.cms-button,.cms-button--secondary,.cms-add-btn { min-height:44px; border-radius:11px; transition:transform .2s,box-shadow .2s,background .2s; }
.cms-button:hover,.cms-button--secondary:hover,.cms-add-btn:hover { transform:translateY(-2px); box-shadow:0 8px 18px rgba(85,64,201,.12); }
.cms-button { background:linear-gradient(135deg,#6545ed,#8a5dff); }
.cms-button--secondary { color:#5540c9; background:#fff; border-color:#dcd8ff; }
.cms-array-list { gap:.75rem; }
.cms-array-item { padding:1rem; border-color:#e5e9f2; border-radius:14px; box-shadow:0 4px 14px rgba(36,47,85,.035); }
.cms-array-item__num { color:#6d4aff; }
.cms-pricing-group-item { display:grid; grid-template-columns:1fr; gap:.8rem; padding:1rem 1.1rem 1.05rem; border:1px solid #ddd8ff; border-radius:16px; background:linear-gradient(145deg,#fff,#faf9ff); box-shadow:0 7px 18px rgba(85,64,201,.06); }
.cms-pricing-group-item__title { display:flex; align-items:center; justify-content:space-between; margin:0; padding-bottom:.65rem; border-bottom:1px solid #eeebff; font-size:.8rem; }
.cms-pricing-group-fields { grid-template-columns:1.1fr 1.6fr .75fr; gap:.7rem; align-items:end; }
.cms-pricing-group-fields .cms-field { margin-bottom:0; }
.cms-pricing-group-actions { display:flex; align-items:center; justify-content:space-between; gap:.75rem; padding-top:.15rem; }
.cms-pricing-group-actions .cms-switch { order:2; }
.cms-remove-button { border:0; border-radius:9px; padding:.45rem .8rem; color:#b4233f; background:#fff0f3; cursor:pointer; font:inherit; font-size:.8rem; font-weight:900; transition:background .2s,transform .2s; }
.cms-remove-button:hover { background:#ffe1e8; transform:translateY(-1px); }
.cms-add-btn { margin-top:.75rem; background:#f4f1ff; }
.cms-image-field { padding:.7rem; border:1px dashed #d4cef9; border-radius:12px; background:#faf9ff; }
@media(max-width:700px){.cms-form.subscription-cms-form{display:flex;padding:.65rem;border-radius:18px}.cms-form.subscription-cms-form::before{min-height:60px;padding:0 1rem;font-size:1rem}.cms-section{padding:1rem;border-radius:16px}.cms-section--collapsible{padding:0}.cms-section--collapsible > .cms-section-title{padding:.95rem}.cms-section--collapsible > :not(summary){margin-inline:1rem}.cms-section--collapsible > :last-child{margin-bottom:1rem}.cms-row,.cms-row-3,.cms-pricing-group-fields{grid-template-columns:1fr}.cms-subsection{padding:.8rem}}
`;
