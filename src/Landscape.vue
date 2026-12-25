<template>
  <svg
    class="land"
    viewBox="0 0 660 260"
    preserveAspectRatio="xMaxYMid slice"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sky" x1="0" x2="0.82" y2="0.48">
        <stop stop-color="#10796c" />
        <stop offset=".55" stop-color="#20aa91" />
        <stop offset="1" stop-color="#a6e9c3" />
      </linearGradient>
      <linearGradient id="shade">
        <stop stop-color="#05685e" />
        <stop offset=".38" stop-color="#046d62" stop-opacity=".94" />
        <stop offset=".86" stop-color="#087968" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="lake" x2="0" y2="1">
        <stop stop-color="#aff2d8" />
        <stop offset="1" stop-color="#1ba994" />
      </linearGradient>
      <path
        id="pine"
        d="M0 0l-4 12 2-1-6 12 4-1-8 15 10-3v7h4v-7l10 3-8-15 4 1-6-12 2 1Z"
      />
    </defs>
    <path fill="url(#sky)" d="M0 0H660V260H0Z" />
    <circle cx="534" cy="83" r="66" fill="#ffffc3" opacity=".16" />
    <circle cx="534" cy="83" r="47" fill="#ffffc3" opacity=".29" />
    <circle cx="534" cy="83" r="34" fill="#fff9c6" />
    <path
      d="M230 152 338 93 366 111 438 56 490 105 510 91 550 128 605 72 660 115V213H230Z"
      fill="#69c8ac"
    />
    <path
      d="M438 56 490 105 469 97 451 80 447 87 438 71 416 86Z"
      fill="#b5e8cf"
    />
    <path d="M220 143Q300 75 405 128T545 130T660 79V222H220Z" fill="#3eb598" />
    <path d="M190 100Q330 79 420 149L513 186 250 198Z" fill="#198e80" />
    <path d="M660 110Q607 111 551 154L490 175H660Z" fill="#168373" />
    <path d="M0 162H660V260H0Z" fill="url(#lake)" />
    <path
      d="M501 166h60m-42 5h28m-62 6h62m-32 8h59m-117 11h47m25 4h51m-56 8h35"
      stroke="#e8ffd5"
      stroke-width="2"
      opacity=".72"
      stroke-linecap="round"
    />
    <path
      d="M660 143Q622 178 563 185H660ZM240 143Q390 156 468 190L520 202 380 213H240Z"
      fill="#087869"
    />
    <g fill="#096f62">
      <use
        v-for="i in 20"
        :key="i"
        href="#pine"
        :transform="
          'translate(' +
          (309 + i * 7) +
          ' ' +
          (120 + i * 3 - 14 * Math.sin(i * 2)) +
          ') scale(' +
          (1 - i / 30) +
          ')'
        "
      />
    </g>
    <path d="M660 199Q589 223 515 232T384 260H660Z" fill="#076457" />
    <g fill="#05594f">
      <use
        v-for="i in 15"
        :key="i"
        href="#pine"
        :transform="
          'translate(' +
          (525 + i * 10) +
          ' ' +
          (229 - 7 * i + 12 * Math.cos(i * 2)) +
          ') scale(' +
          (0.36 + i * 0.11) +
          ')'
        "
      />
    </g>
    <path
      d="M452 34q6-2 10 4 3-7 10-8m11 20q4-2 7 2 2-5 7-5"
      fill="none"
      stroke="#287f70"
      stroke-width="2"
      stroke-linecap="round"
    />
    <path fill="url(#shade)" d="M0 0H660V260H0Z" />
  </svg>
</template>
