// Reviewer avatar artwork: inline SVG faces for the six seats with holiday accessories.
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
    let holidayBack = '';
    let holidayFront = '';
    switch (id) {
      case 'newbie':
        detail = `
          <path d="M28 43c-1-17 9-27 23-27 13 0 21 9 21 24-6-4-11-9-15-13-7 4-17 6-29 5Z" fill="#5A3A2B"/>
          ${eyes()}
          <path d="M44 54q6 5 12 0" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>`;
        holidayFront = `
          <g class="holiday-hat holiday-hat--santa">
            <path d="M26 27c1-13 9-22 22-23 11-1 19 5 23 16-7-3-14-4-21-2-9 2-17 5-24 9Z" fill="#B9362C"/>
            <path d="M58 11c8-4 15 1 16 8 1 5-2 9-6 11-2-7-6-11-13-12 1-2 2-5 3-7Z" fill="#A82A22"/>
            <path d="M25 27c10-2 18 1 26 0 8-1 15-4 22-8 3 5 0 10-6 12-10 4-27 5-39 2Z" fill="#FFF8EC" stroke="#E8D5B4" stroke-width="1.1"/>
            <circle class="hat-pom" cx="76" cy="30" r="5.8" fill="#FFF8EC" stroke="#E8D5B4" stroke-width="1.1"/>
            <path d="M35 26c3-4 7-4 10-1-3 2-7 2-10 1Z" fill="#2E7D58"/>
            <path d="M44 25c3-4 7-4 9-1-3 2-6 2-9 1Z" fill="#3E9671"/>
            <circle cx="41" cy="26" r="2" fill="#D64B3E"/>
          </g>`;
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
        holidayBack = `
          <g class="antlers" fill="none" stroke="#8B5A33" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M35 32c-6-8-9-15-8-23"/>
            <path d="M28 16c-6 0-10 3-12 8"/>
            <path d="M27 9c-5 1-8 4-9 8"/>
            <path d="M65 32c6-8 9-15 8-23"/>
            <path d="M72 16c6 0 10 3 12 8"/>
            <path d="M73 9c5 1 8 4 9 8"/>
          </g>`;
        holidayFront = `<circle class="rudolph-nose" cx="50" cy="49.5" r="3.8" fill="#E5503F" stroke="#9E2C24" stroke-width="1.1"/>`;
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
        holidayFront = `
          <g class="holiday-hat holiday-hat--elf">
            <path d="M28 28C30 15 40 6 54 6c8 0 14 3 19 10-6 1-11 4-15 9-4 5-6 8-8 11-7-4-14-6-22-4Z" fill="#2E7D58"/>
            <path d="M60 12c7-2 13 0 16 4-4 1-7 3-9 6-3 1-6 3-9 6 1-6 1-11 2-16Z" fill="#3E9671"/>
            <path d="M26 28c8-3 17-2 25 2 5-2 10-5 17-7 2 4-1 8-7 10-10 4-23 3-35-5Z" fill="#C43A30"/>
            <path d="M34 25c5-1 9 0 13 2M51 27c4-1 8-3 12-6" fill="none" stroke="#F6DFA6" stroke-width="2" stroke-linecap="round"/>
            <g class="holiday-bell">
              <circle cx="76" cy="14" r="4.6" fill="#F2C14E" stroke="#A97918" stroke-width="1.3"/>
              <path d="M73.5 17.5h5M76 17.5v2.6" stroke="#A97918" stroke-width="1.4" stroke-linecap="round"/>
            </g>
          </g>`;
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
        holidayFront = `
          <g class="holiday-earmuffs">
            <path d="M25 45c0-22 11-35 25-35s25 13 25 35" fill="none" stroke="#B9362C" stroke-width="4.2" stroke-linecap="round"/>
            <ellipse cx="24" cy="48" rx="7.4" ry="11" fill="#FFF8EC" stroke="#E4CDAE" stroke-width="1.4"/>
            <ellipse cx="76" cy="48" rx="7.4" ry="11" fill="#FFF8EC" stroke="#E4CDAE" stroke-width="1.4"/>
            <path d="M25 42c-2 2-3 5-3 8M75 42c2 2 3 5 3 8" fill="none" stroke="#D5B78D" stroke-width="1.5" stroke-linecap="round"/>
            <path class="sparkle-star" d="M68 13l1.8 3.8 3.9.5-2.8 2.7.7 3.9-3.6-2-3.6 2 .7-3.9-2.8-2.7 3.9-.5Z" fill="#F2C14E"/>
          </g>`;
        break;
      case 'mobile':
        detail = `
          <circle cx="73" cy="25" r="9" fill="#3A2C2A"/>
          <path d="M28 43c0-16 9-26 22-26 12 0 20 8 22 21-8 2-15 5-21 10-6-3-14-5-23-5Z" fill="#3A2C2A"/>
          ${eyes()}
          <path d="M44 54q6 5 12 0" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>
          <rect x="65" y="59" width="13" height="20" rx="3" fill="#B9362C" stroke="#7E211B" stroke-width="2"/>
          <rect x="67.6" y="62" width="7.8" height="11" rx="1.2" fill="#FFF4DC"/>
          <path d="M71.5 64l2.4 4.6h-4.8Z" fill="#2E7D58"/>`;
        holidayFront = `
          <g class="holiday-hat holiday-hat--beanie">
            <path d="M28 33c1-14 10-23 23-23 11 0 19 7 22 19-13 4-30 5-45 4Z" fill="#207E73"/>
            <path d="M30 27c12-3 26-5 42-7M33 20c10-3 21-4 32-4" fill="none" stroke="#FFF8EC" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
            <path d="M26 32c14 2 30 1 48-4 2 5-1 9-6 10-14 3-28 3-41-2Z" fill="#FFF8EC" stroke="#E4CDAE" stroke-width="1.2"/>
            <circle class="hat-pom" cx="73" cy="15" r="5.8" fill="#B9362C" stroke="#8E241F" stroke-width="1.2"/>
          </g>`;
        break;
      case 'debug':
        detail = `
          <path d="M29 42c0-16 9-26 22-26 12 0 20 8 21 20-8 3-16 6-23 11-6-3-13-5-20-5Z" fill="#3F2C3A"/>
          ${eyes()}
          <path d="M45 54q5 5 11 1" fill="none" stroke="#7D3E32" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="73" cy="50" r="10" fill="rgba(255,255,255,0.28)" stroke="#5F386C" stroke-width="3.4"/>
          <path class="lens-star" d="M73 44l1.5 3.4 3.5.4-2.6 2.4.7 3.5-3.1-1.8-3.1 1.8.7-3.5-2.6-2.4 3.5-.4Z" fill="#FFF8EC" opacity="0.9"/>
          <path d="M80.5 57.5l8 8" stroke="#5F386C" stroke-width="4.5" stroke-linecap="round"/>`;
        holidayFront = `
          <g class="holiday-hat holiday-hat--plaid">
            <path d="M28 33c2-14 10-23 23-23 11 0 19 8 21 21-14 4-30 5-44 2Z" fill="#245B45"/>
            <path d="M31 27c11-3 25-5 40-7M34 21c9-3 19-5 31-5M38 15c5-2 12-3 19-3" fill="none" stroke="#B9362C" stroke-width="2" opacity="0.82"/>
            <path d="M35 29c12 0 25-1 36-4" fill="none" stroke="#F2C14E" stroke-width="1.4" opacity="0.9"/>
            <path d="M25 32c9 2 20 2 32 0 8-1 14-3 18-6 1 4-3 8-10 10-13 3-27 2-37-1Z" fill="#1C4C3A"/>
            <circle class="hat-button" cx="51" cy="30" r="2.4" fill="#F2C14E"/>
          </g>`;
        break;
    }
    return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="50" fill="var(--agent-soft)"/>
      ${holidayBack}
      ${shoulders}
      ${face}
      ${detail}
      ${holidayFront}
    </svg>`;
  }

  RT.avatarSvg = avatarSvg;
})(window.RoundTable);
