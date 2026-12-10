const MODULES = [
  { n: 1, href: '#separation', title: 'Why separation happens', q: 'Why do two compounds in the same vial come out at different times?', tag: '3D animation' },
  { n: 2, href: '#column', title: 'Inside the column', q: 'Why do smaller particles give sharper peaks but higher pressure?', tag: '3D bead + van Deemter' },
  { n: '3–4', href: '#simulator', title: 'Chromatogram lab', q: 'Why does more organic make everything elute sooner? What do k, N and resolution measure?', tag: 'Simulator' },
  { n: 5, href: '#instrument', title: 'The instrument, part by part', q: 'Why degas? Why a column oven? Why a specific wavelength?', tag: '3D explorer' },
  { n: 6, title: 'From peak to number', q: 'Why does peak area track concentration, and why run standards?', tag: 'Coming soon' },
  { n: 7, title: 'The why behind bench habits', q: 'Why filter, why match the sample solvent, why does pipetting error matter?', tag: 'Coming soon' },
  { n: 8, href: '#troubleshooting', title: 'Troubleshooting', q: 'What causes high pressure, tailing, ghost peaks and drifting retention?', tag: '14 diagnostic cards' },
  { n: 9, title: 'Connecting it to ChemStation', q: 'What does each method setting change physically?', tag: 'Coming soon' },
];

export function mount(el) {
  el.innerHTML = `
    <h1>Learn <em>why</em> HPLC works</h1>
    <p class="lead">You already know how to run a sample. These modules show what is happening inside the instrument and column, so the settings in your method start to make sense. Every module is interactive: drag, rotate and tweak things and watch what changes.</p>
    <div class="grid cards">
      ${MODULES.map((m) => `
        <${m.href ? `a href="${m.href}"` : 'div'} class="card ${m.href ? '' : 'soon'}">
          <div class="num">Module ${m.n}</div>
          <h3>${m.title}</h3>
          <p>${m.q}</p>
          <span class="tag">${m.tag}</span>
        </${m.href ? 'a' : 'div'}>`).join('')}
    </div>
    <p class="hint" style="margin-top:20px">The numbers in this app come from simplified textbook equations with realistic sizes. They build intuition; they are not a substitute for your lab's validated methods.</p>
  `;
}
