import template from './sw-ops-health-card.html.twig';
import './sw-ops-health-card.scss';

const { Component, Mixin } = Shopware;

/**
 * SwOpsHealthCard
 *
 * Ruft FroshTools- und Shopware-API-Endpoints ab und zeigt kritische
 * Queue- und ScheduledTask-Metriken auf der Admin-Startseite.
 *
 * Abhängigkeit: FroshTools muss installiert und aktiv sein.
 * Queue-Endpoint:          GET /api/_action/frosh-tools/queue/list  (FroshTools)
 * Scheduled-Task-Endpoint: Shopware DAL via repositoryFactory       (kein FroshTools-List-Endpoint vorhanden)
 */
Component.register('sw-ops-health-card', {
    template,

    mixins: [
        Mixin.getByName('notification'),
    ],

    data() {
        return {
            isLoading: false,
            queue: [],
            scheduledTasks: [],
            lastUpdated: null,
            refreshInterval: null,
        };
    },

    computed: {
        /**
         * Gibt nur Tasks zurück die als "stuck" gelten:
         * Status queued/running aber lastExecutionTime älter als 2x ihr Intervall.
         */
        criticalTasks() {
            return this.scheduledTasks.filter((task) => {
                if (!['queued', 'running'].includes(task.status)) {
                    return false;
                }
                if (!task.lastExecutionTime || !task.runInterval) {
                    return false;
                }
                const lastRun = new Date(task.lastExecutionTime).getTime();
                const overdueThreshold = Date.now() - (task.runInterval * 2 * 1000);
                return lastRun < overdueThreshold;
            });
        },

        failedMessages() {
            return this.queue.filter(q => q.name === 'failed' && q.size > 0);
        },

        overallStatus() {
            if (this.failedMessages.length > 0 || this.criticalTasks.length > 0) {
                return 'critical';
            }

            const highPending = this.queue
                .filter(q => q.name !== 'failed')
                .some(q => q.size > 500);

            return highPending ? 'warning' : 'ok';
        },

        statusColor() {
            return {
                critical: '#e53935',
                warning: '#f57c00',
                ok: '#43a047',
            }[this.overallStatus];
        },

        statusLabel() {
            return {
                critical: 'Kritisch',
                warning: 'Warnung',
                ok: 'OK',
            }[this.overallStatus];
        },
    },

    created() {
        this.fetchData();
        // Auto-refresh alle 60 Sekunden
        this.refreshInterval = setInterval(this.fetchData, 60000);
    },

    beforeDestroy() {
        if (this.refreshInterval) {
            clearInterval(this.refreshInterval);
        }
    },

    methods: {
        async fetchData() {
            this.isLoading = true;
            try {
                await Promise.all([
                    this.fetchQueue(),
                    this.fetchScheduledTasks(),
                ]);
                this.lastUpdated = new Date();
            } catch (e) {
                this.createNotificationError({
                    title: 'SW Ops Health',
                    message: 'FroshTools-Daten konnten nicht geladen werden. Ist das Plugin aktiv?',
                });
            } finally {
                this.isLoading = false;
            }
        },

        async fetchQueue() {
            const response = await Shopware.Service('syncService')
                .httpClient
                .get('/_action/frosh-tools/queue/list', {
                    headers: Shopware.Service('syncService').getBasicHeaders(),
                });
            this.queue = Array.isArray(response.data) ? response.data : [];
        },

        async fetchScheduledTasks() {
            const repository = Shopware.Service('repositoryFactory').create('scheduled_task');
            const criteria = new Shopware.Data.Criteria();
            criteria.setLimit(500);
            const result = await repository.search(criteria, Shopware.Context.api);
            this.scheduledTasks = result.map(task => ({
                id: task.id,
                name: task.name,
                status: task.status,
                lastExecutionTime: task.lastExecutionTime,
                runInterval: task.runInterval,
            }));
        },

        formatTime(dateString) {
            if (!dateString) return '–';
            return new Date(dateString).toLocaleString('de-DE');
        },
    },
});
