/* Load each section independently after the session has been checked. */
(function () {
  'use strict';
  const sections = [
    { routes: ['evaluate'], survey: 'form', styles: ['survey'], files: ['survey.js'] },
    { routes: ['dashboard'], survey: 'dashboard', chart: true, files: ['dashboard.js'] },
    { routes: ['quality'], survey: 'quality', chart: true, files: ['dashboard.js'] },
    { routes: ['reports'], survey: 'rows', styles: ['reports'], files: ['reports.js'] },
    { routes: ['admin'], survey: 'admin', files: ['admin.js'] },
    { routes: ['licensure', 'licensure-topnotchers', 'licensure-manage'], chartRoutes: ['licensure'], files: ['licensure.js'] },
    { routes: ['kpi', 'kpi-manage'], styles: ['kpi'], files: ['kpi.js'] },
    { routes: ['dpcr','dpcr-trash'], styles: ['kpi','dpcr'], files: ['dpcr.js'] },
    { routes: ['finance', 'finance-findings', 'finance-annexes', 'finance-manage'], chartRoutes: ['finance'], styles: ['finance'], files: ['finance.js', 'finance-manage.js'] },
    { routes: ['infrastructure', 'infrastructure-manage'], styles: ['infrastructure', 'infrastructure-gallery'], files: ['infrastructure-gallery.js', 'infrastructure.js'] },
    { routes: ['publications', 'publications-dashboard', 'publications-manage', 'publications-unpublished', 'publication-rankings', 'faculty-rankings'], styles: ['kpi', 'publications'], files: ['scopus-review.js', 'publications.js'] },
    { routes: ['annual-report'], styles: ['kpi', 'annual-report', 'annual-reader'], files: ['annual-reader.js', 'annual-report.js'] },
    { routes: ['account', 'users'], files: ['users.js'] },
    { routes: ['change-history'], files: ['change-history.js'] },
    { routes: ['directory-settings'], styles: ['kpi', 'directory-settings'], files: ['directory-settings.js'] },
    { routes: ['ter', 'ter-performance', 'ter-faculty'], styles: ['ter'], files: ['ter-report.js', 'ter.js'] },
    { routes: ['ter-manage'], styles: ['ter'], adminFiles: ['ter-pdf-parser.js', 'ter-import.js'], files: ['ter-report.js', 'ter.js'] }
  ];
  const scripts = new Map();
  const styles = new Map();
  const styleLinks = [...document.getElementById('ome-section-styles').content.querySelectorAll('link')];
  let chartRequest;
  const revision = '20261122-optimization-v1';
  const scriptRevisions = Object.fromEntries([
    'dashboard.js', 'directory-settings.js', 'finance.js',
    'kpi.js', 'licensure.js', 'publications.js', 'reports.js'
  ].map(file => [file, '20261122-workspace-v1']));
  for (const file of ['admin.js', 'change-history.js', 'directory-settings.js', 'infrastructure.js', 'kpi.js', 'licensure.js', 'publications.js', 'survey.js', 'ter.js', 'users.js']) {
    scriptRevisions[file] = '20261123-viewer-access';
  }
  for (const file of ['change-history.js', 'infrastructure.js', 'publications.js', 'ter.js']) {
    scriptRevisions[file] = '20261123-viewer-navigation';
  }
  scriptRevisions['annual-reader.js'] = scriptRevisions['annual-report.js'] = '20261123-annual-reports-saved-list';
  for (const file of ['admin.js', 'change-history.js', 'core.js', 'dashboard.js', 'infrastructure.js', 'licensure.js',
    'publications.js', 'scopus-review.js', 'ter.js', 'ter-import.js', 'users.js']) {
    scriptRevisions[file] = '20261124-title-case';
  }

  scriptRevisions['infrastructure.js'] = scriptRevisions['infrastructure-gallery.js'] = '20261217-image-zoom';

  scriptRevisions['scopus-review.js'] = scriptRevisions['publications.js'] = '20261206-csv-only';

  scriptRevisions['directory-settings.js'] = '20261124-centered-affiliations';
  scriptRevisions['reports.js'] = '20261126-report-narrative';

  scriptRevisions['kpi.js'] = '20261215-kpi-office-display';
  scriptRevisions['licensure.js'] = '20261215-examination-names';
  scriptRevisions['dpcr.js'] = '20261216-dpcr-symbols';
  scriptRevisions['users.js'] = '20261217-manage-users';
  scriptRevisions['finance.js'] = scriptRevisions['finance-manage.js'] = '20261216-excel';
  scriptRevisions['change-history.js'] = '20261217-account-history';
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
      const modules = user?.role === 'admin' && section.adminFiles ? [...section.adminFiles, ...section.files] : section.files;
      const files = modules.reduce((ready, file) => ready.then(() => loadScript(file)), Promise.resolve());
      const [state] = await Promise.all([survey, files]);
      return state;
    });
    const [state] = await Promise.all([script, style, graph]);
    return state;
  }

  window.OMESections = { sectionFor, load, charts };
})();
