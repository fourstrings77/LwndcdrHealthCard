import './components/sw-ops-health-card';
import template from './override/sw-dashboard-index.html.twig';

Shopware.Component.override('sw-dashboard-index', {
    template,
});
