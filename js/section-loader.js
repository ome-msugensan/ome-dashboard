/* Load each section independently after the session has been checked. */
(function () {
  'use strict';
  const sections = [
    { routes: ['evaluate'], survey: 'form', styles: ['survey'], files: ['survey.js'] },
    { routes: ['dashboard'], survey: 'dashboard', chart: true, files: ['dashboard.js'] },
    { routes: ['quality'], survey: 'quality', chart: true, files: ['dashboard.js'] },
    { routes: ['reports'], survey: 'rows', files: ['reports.js'] },
    { routes: ['admin'], survey: 'admin', files: ['admin.js'] },
    { routes: ['licensure', 'licensure-topnotchers', 'licensure-manage'], chartRoutes: ['licensure'], files: ['licensure.js'] },
    { routes: ['kpi', 'kpi-manage'], styles: ['kpi'], files: ['kpi.js'] },
    { routes: ['finance', 'finance-findings', 'finance-annexes'], chartRoutes: ['finance'], styles: ['finance'], files: ['finance.js'] },
    { routes: ['infrastructure', 'infrastructure-manage'], styles: ['infrastructure'], files: ['infrastructure.js'] },
    { routes: ['publications', 'publications-dashboard', 'publications-manage', 'publications-unpublished', 'publication-rankings', 'faculty-rankings'], styles: ['kpi', 'publications'], files: ['scopus-review.js', 'publications.js'] },
    { routes: ['annual-report'], styles: ['kpi', 'annual-report', 'annual-reader'], files: ['annual-reader.js', 'annual-report.js'] },
    { routes: ['account', 'users'], files: ['users.js'] },
    { routes: ['change-history'], files: ['change-history.js'] },
    { routes: ['directory-settings'], styles: ['kpi', 'directory-settings'], files: ['directory-settings.js'] },
    { routes: ['ter', 'ter-performance', 'ter-faculty'], styles: ['ter'], files: ['ter-report.js', 'ter.js'] },
    { routes: ['ter-manage'], styles: ['ter'], files: ['ter-pdf-parser.js', 'ter-import.js', 'ter-report.js', 'ter.js'] }
  ];
  const scripts = new Map();
  const styles = new Map();
  const styleLinks = [...document.getElementById('ome-section-styles').content.querySelectorAll('link')];
  let chartRequest;
  const revision = '20261122-optimization-v1';
  const scriptRevisions = Object.fromEntries([
    'annual-report.js', 'dashboard.js', 'directory-settings.js', 'finance.js', 'infrastructure.js',
    'kpi.js', 'licensure.js', 'publications.js', 'reports.js', 'ter.js'
  ].map(file => [file, '20261122-workspace-v1']));

  function loadScript(file) {
    if (!scripts.has(file)) {
      const script = document.createElement('script');
      script.src = 'js/' + file + '?v=' + (scriptRevisions[file] ?? revision);
      const ready = new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = () => {
          scripts.delete(file);
          script.remove();
          reject(new Error('A section file could not be loaded. Please try again.'));
        };
      });
      scripts.set(file, ready);
      document.body.append(script);
    }
    return scripts.get(file);
  }

  function loadStyle(name) {
    if (!styles.has(name)) {
      const index = styleLinks.findIndex(link => link.getAttribute('href').startsWith('css/' + name + '.css?'));
      const link = styleLinks[index].cloneNode();
      link.dataset.omeStylePosition = index;
      const ready = new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = () => { styles.delete(name); link.remove(); reject(new Error('Could not load section styles.')); };
      });
      styles.set(name, ready);
      const anchor = [...document.querySelectorAll('[data-ome-style-position]')].find(item => Number(item.dataset.omeStylePosition) > index);
      document.head.insertBefore(link, anchor || document.getElementById('ome-shared-styles'));
    }
    return styles.get(name);
  }

  function charts() {
    if (window.Chart) return Promise.resolve(true);
    if (!chartRequest) chartRequest = new Promise(resolve => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
      const finish = available => {
        clearTimeout(timeout);
        if (!available) { chartRequest = null; script.remove(); }
        resolve(available);
      };
      const timeout = setTimeout(() => finish(false), 5000);
      script.onload = () => finish(Boolean(window.Chart));
      script.onerror = () => finish(false);
      document.head.append(script);
    });
    return chartRequest;
  }

  function sectionFor(name) {
    return sections.find(section => section.routes.includes(name));
  }

  async function load(section, user, name) {
    const style = Promise.all((section.styles || []).map(loadStyle));
    const graph = section.chart || section.chartRoutes?.includes(name) ? charts() : null;
    const script = loadScript('core.js').then(async () => {
      OME.Store.setUser(user);
      const survey = section.survey ? OME.Store.loadSurvey(section.survey) : null;
      const files = section.files.reduce((ready, file) => ready.then(() => loadScript(file)), Promise.resolve());
      const [state] = await Promise.all([survey, files]);
      return state;
    });
    const [state] = await Promise.all([script, style, graph]);
    return state;
  }

  window.OMESections = { sectionFor, load, charts };
})();
