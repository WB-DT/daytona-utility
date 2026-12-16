// Reviewer avatar artwork: static inline SVG faces for the six seats.
(function (RT) {
  'use strict';

  function avatarSvg(id) {
    const face = `
      <ellipse cx="50" cy="45" rx="21" ry="22" fill="#F6CBA8"/>
      <circle cx="36.5" cy="52" r="4.2" fill="#F09B89" opacity="0.55"/>
      <circle cx="63.5" cy="52" r="4.2" fill="#F09B89" opacity="0.55"/>
      <path d="M43 54q7 6 14 0" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>`;
    const eyes = extra => `
      <g class="eye"><circle cx="42" cy="44" r="${extra || 2.6}" fill="#1E2B33"/></g>
      <g class="eye"><circle cx="58" cy="44" r="${extra || 2.6}" fill="#1E2B33"/></g>`;
    const shoulders = `
      <path d="M12 100c1-21 17-33 38-33s37 12 38 33" fill="var(--agent)"/>
      <rect x="43" y="61" width="14" height="12" rx="5" fill="#E6AE86"/>`;
    let detail = '';
    switch (id) {
      case 'newbie':
        detail = `
          <path d="M28 43c-1-17 9-27 23-27 13 0 21 9 21 24-6-4-11-9-15-13-7 4-17 6-29 5Z" fill="#5A3A2B"/>
          <path d="M50 17c0-6 3-10 8-11" fill="none" stroke="#2F7A58" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M50 17c-6 0-10-3-11-8 6-1 10 2 11 8Z" fill="#3F8F6B"/>
          <path d="M53 15c5-1 9-4 10-9-6 0-10 3-10 9Z" fill="#67AE82"/>
          ${eyes()}
          <path d="M44 54q6 5 12 0" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>`;
        break;
      case 'power':
        detail = `
          <path d="M28 43c0-16 9-26 22-26s22 10 22 26c-5-4-9-9-12-15-8 5-18 7-32 5Z" fill="#2C3144"/>
          <path d="M24 44c0-16 11-28 26-28s26 12 26 28" fill="none" stroke="#34479A" stroke-width="5" stroke-linecap="round"/>
          <rect x="17" y="39" width="10" height="17" rx="5" fill="#5367C7"/>
          <rect x="73" y="39" width="10" height="17" rx="5" fill="#5367C7"/>
          ${eyes()}
          <path d="M44 53q6 6 13 1" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M50 72l-6 10h5l-2 8 9-12h-5l3-6Z" fill="#F2B84A"/>`;
        break;
      case 'chaos':
        detail = `
          <g fill="#7B3F2E">
            <circle cx="31" cy="28" r="9"/><circle cx="43" cy="20" r="10"/>
            <circle cx="57" cy="20" r="10"/><circle cx="68" cy="29" r="9"/>
            <circle cx="25" cy="40" r="7"/><circle cx="74" cy="40" r="7"/>
          </g>
          ${eyes(3)}
          <ellipse cx="50" cy="54.5" rx="3.2" ry="3.8" fill="#7D3E32"/>
          <path d="M82 20l5-4M86 25l6-1" stroke="#F2B84A" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="86" cy="32" r="2.3" fill="#E4634B"/>`;
        break;
      case 'a11y':
        detail = `
          <path d="M27 46c0-19 9-29 23-29s23 10 23 29c0 10-4 17-8 21H35c-4-4-8-11-8-21Z" fill="#4E3B2F"/>
          <ellipse cx="50" cy="46" rx="20" ry="21" fill="#F6CBA8"/>
          <path d="M31 40c3-13 10-20 21-20 10 0 17 6 20 17-8-4-17-6-28-4-5 1-9 3-13 7Z" fill="#4E3B2F"/>
          <circle cx="41" cy="45" r="7.5" fill="rgba(255,255,255,0.22)" stroke="#26343A" stroke-width="2.4"/>
          <circle cx="59" cy="45" r="7.5" fill="rgba(255,255,255,0.22)" stroke="#26343A" stroke-width="2.4"/>
          <path d="M48.5 45h3" stroke="#26343A" stroke-width="2.2" stroke-linecap="round"/>
          <circle class="eye" cx="41" cy="45" r="2.4" fill="#1E2B33"/>
          <circle class="eye" cx="59" cy="45" r="2.4" fill="#1E2B33"/>
          <path d="M43 56q7 5 14 0" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>`;
        break;
      case 'mobile':
        detail = `
          <circle cx="73" cy="25" r="9" fill="#3A2C2A"/>
          <path d="M28 43c0-16 9-26 22-26 12 0 20 8 22 21-8 2-15 5-21 10-6-3-14-5-23-5Z" fill="#3A2C2A"/>
          ${eyes()}
          <path d="M44 54q6 5 12 0" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>
          <rect x="65" y="59" width="13" height="20" rx="3" fill="#1F8A84" stroke="#0F5F5B" stroke-width="2"/>
          <rect x="67.6" y="62" width="7.8" height="11" rx="1.2" fill="#D9F0EE"/>`;
        break;
      case 'debug':
        detail = `
          <path d="M29 42c0-16 9-26 22-26 12 0 20 8 21 20-8 3-16 6-23 11-6-3-13-5-20-5Z" fill="#3F2C3A"/>
          ${eyes()}
          <path d="M45 54q5 5 11 1" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="73" cy="50" r="10" fill="rgba(255,255,255,0.28)" stroke="#5F386C" stroke-width="3.4"/>
          <path d="M80.5 57.5l8 8" stroke="#5F386C" stroke-width="4.5" stroke-linecap="round"/>`;
        break;
    }
    return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="50" fill="var(--agent-soft)"/>
      ${shoulders}
      ${face}
      ${detail}
    </svg>`;
  }

  RT.avatarSvg = avatarSvg;
})(window.RoundTable);
