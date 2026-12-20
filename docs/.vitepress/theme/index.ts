import { installUiLabels } from './ui-labels';
import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import { h } from 'vue';
import ManualEvidence from './components/ManualEvidence.vue';
import DatabaseProfile from './components/DatabaseProfile.vue';
import DatabaseWorkbench from './components/DatabaseWorkbench.vue';
import SampleDataWorkbench from './components/SampleDataWorkbench.vue';
import EngineSupportTable from './components/EngineSupportTable.vue';
import DatabaseCoreGuide from './components/DatabaseCoreGuide.vue';
import DatabaseVersionGuide from './components/DatabaseVersionGuide.vue';
import ConnectionStringMatrix from './components/ConnectionStringMatrix.vue';
import PlaygroundSidebarExplorer from './components/PlaygroundSidebarExplorer.vue';
import PlaygroundContextNav from './components/PlaygroundContextNav.vue';
import DatabaseCatalogGrid from './components/DatabaseCatalogGrid.vue';
import DatabaseLogo from './components/DatabaseLogo.vue';
import DockerTooling from './components/DockerTooling.vue';
import DockerCommands from './components/docker-commands/DockerCommands.vue';
import './doc-baseline.css';
import './styles.css';

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, {
    'sidebar-nav-before': () => h(PlaygroundSidebarExplorer),
    'doc-before': () => h(PlaygroundContextNav),
  }),
  enhanceApp({ app }) {
    installUiLabels(app);
    app.component('ManualEvidence', ManualEvidence);
    app.component('DatabaseProfile', DatabaseProfile);
    app.component('DatabaseWorkbench', DatabaseWorkbench);
    app.component('SampleDataWorkbench', SampleDataWorkbench);
    app.component('EngineSupportTable', EngineSupportTable);
    app.component('DatabaseCoreGuide', DatabaseCoreGuide);
    app.component('DatabaseVersionGuide', DatabaseVersionGuide);
    app.component('ConnectionStringMatrix', ConnectionStringMatrix);
    app.component('DatabaseCatalogGrid', DatabaseCatalogGrid);
    app.component('DatabaseLogo', DatabaseLogo);
    app.component('DockerTooling', DockerTooling);
    app.component('DockerCommands', DockerCommands);
  },
} satisfies Theme;
