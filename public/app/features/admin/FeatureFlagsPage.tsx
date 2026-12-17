import { css } from '@emotion/css';
import { useCallback, useMemo, useState } from 'react';
import { useAsync, useAsyncFn } from 'react-use';

import { GrafanaTheme2 } from '@grafana/data';
import { Trans, t } from '@grafana/i18n';
import { config, getBackendSrv } from '@grafana/runtime';
import { Alert, Badge, Box, FilterInput, InlineSwitch, Stack, Text, useStyles2 } from '@grafana/ui';
import { Page } from 'app/core/components/Page/Page';
import { contextSrv } from 'app/core/services/context_srv';
import { AccessControlAction } from 'app/types/accessControl';

type FeatureFlagDTO = {
  name: string;
  description: string;
  stage: string;
  enabled: boolean;
  requiresRestart: boolean;
  frontendOnly: boolean;
  writeable: boolean;
};

function stageBadgeColor(stage: string): 'blue' | 'orange' | 'green' | 'purple' | 'red' {
  switch (stage) {
    case 'GA':
      return 'green';
    case 'preview':
    case 'publicPreview':
      return 'blue';
    case 'experimental':
      return 'orange';
    case 'deprecated':
      return 'red';
    default:
      return 'purple';
  }
}

export default function FeatureFlagsPage() {
  const styles = useStyles2(getStyles);
  const canWrite = contextSrv.hasPermission(AccessControlAction.FeatureManagementWrite);
  const [search, setSearch] = useState('');
  const [flags, setFlags] = useState<FeatureFlagDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);

  const { loading } = useAsync(async () => {
    const result = await getBackendSrv().get<FeatureFlagDTO[]>('/api/feature-toggles');
    setFlags(result);
  }, []);

  const [, updateFlag] = useAsyncFn(
    async (name: string, enabled: boolean) => {
      setError(null);
      try {
        const updated = await getBackendSrv().put<FeatureFlagDTO>(`/api/feature-toggles/${name}`, { enabled });
        setFlags((current) =>
          current.map((flag) => (flag.name === name ? { ...flag, enabled: updated.enabled } : flag))
        );

        // Keep the frontend config in sync for immediate effect on frontend-only flags.
        (config.featureToggles as Record<string, boolean>)[name] = enabled;

        if (updated.requiresRestart) {
          setRestartRequired(true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : t('admin.feature-flags.update-error', 'Failed to update feature flag'));
      }
    },
    []
  );

  const onToggle = useCallback(
    (flag: FeatureFlagDTO) => {
      if (!canWrite || !flag.writeable) {
        return;
      }
      updateFlag(flag.name, !flag.enabled);
    },
    [canWrite, updateFlag]
  );

  const filteredFlags = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return flags;
    }
    return flags.filter(
      (flag) =>
        flag.name.toLowerCase().includes(query) ||
        flag.description.toLowerCase().includes(query) ||
        flag.stage.toLowerCase().includes(query)
    );
  }, [flags, search]);

  return (
    <Page navId="feature-flags">
      <Page.Contents>
        <Stack direction="column" gap={2}>
          <Alert severity="info" title="">
            <Trans i18nKey="admin.feature-flags.info-description">
              Feature flag changes apply at runtime for this Grafana process. They are not written to your config file.
              Flags that require a restart still need a process restart before every code path picks them up.
            </Trans>
          </Alert>

          {restartRequired && (
            <Alert severity="warning" title={t('admin.feature-flags.restart-title', 'Restart required')}>
              <Trans i18nKey="admin.feature-flags.restart-description">
                At least one updated flag requires a Grafana restart to take full effect.
              </Trans>
            </Alert>
          )}

          {error && (
            <Alert severity="error" title={t('admin.feature-flags.error-title', 'Update failed')}>
              {error}
            </Alert>
          )}

          <FilterInput
            placeholder={t('admin.feature-flags.search-placeholder', 'Search feature flags')}
            value={search}
            onChange={setSearch}
            width={40}
          />

          {loading && (
            <Text color="secondary">
              <Trans i18nKey="admin.feature-flags.loading">Loading feature flags...</Trans>
            </Text>
          )}

          {!loading && (
            <Box>
              <table className={`filter-table filter-table--hover ${styles.table}`}>
                <thead>
                  <tr>
                    <th className={styles.nameCol}>
                      <Trans i18nKey="admin.feature-flags.table.name">Name</Trans>
                    </th>
                    <th>
                      <Trans i18nKey="admin.feature-flags.table.description">Description</Trans>
                    </th>
                    <th className={styles.stageCol}>
                      <Trans i18nKey="admin.feature-flags.table.stage">Stage</Trans>
                    </th>
                    <th className={styles.enabledCol}>
                      <Trans i18nKey="admin.feature-flags.table.enabled">Enabled</Trans>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFlags.map((flag) => (
                    <tr key={flag.name}>
                      <td className={styles.nameCol}>
                        <Stack direction="column" gap={0.5}>
                          <Text weight="medium">{flag.name}</Text>
                          {(flag.requiresRestart || flag.frontendOnly) && (
                            <Stack direction="row" gap={1}>
                              {flag.requiresRestart && (
                                <Badge
                                  text={t('admin.feature-flags.badge.restart', 'Restart')}
                                  color="orange"
                                />
                              )}
                              {flag.frontendOnly && (
                                <Badge
                                  text={t('admin.feature-flags.badge.frontend', 'Frontend')}
                                  color="blue"
                                />
                              )}
                            </Stack>
                          )}
                        </Stack>
                      </td>
                      <td className={styles.descriptionCol}>
                        <div className={styles.descriptionText}>
                          <Text color="secondary">{flag.description || '—'}</Text>
                        </div>
                      </td>
                      <td className={styles.stageCol}>
                        <Badge text={flag.stage} color={stageBadgeColor(flag.stage)} />
                      </td>
                      <td className={styles.enabledCol}>
                        <InlineSwitch
                          value={flag.enabled}
                          disabled={!canWrite || !flag.writeable}
                          onChange={() => onToggle(flag)}
                          showLabel={false}
                          transparent
                        />
                      </td>
                    </tr>
                  ))}
                  {filteredFlags.length === 0 && (
                    <tr>
                      <td colSpan={4}>
                        <Text color="secondary">
                          <Trans i18nKey="admin.feature-flags.empty">No feature flags match your search.</Trans>
                        </Text>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Box>
          )}
        </Stack>
      </Page.Contents>
    </Page>
  );
}

function getStyles(theme: GrafanaTheme2) {
  return {
    table: css({
      width: '100%',
      tableLayout: 'fixed',
    }),
    nameCol: css({
      width: '28%',
      wordBreak: 'break-word',
    }),
    descriptionCol: css({
      overflow: 'hidden',
    }),
    descriptionText: css({
      overflow: 'hidden',
      wordBreak: 'break-word',
      whiteSpace: 'normal',
    }),
    stageCol: css({
      width: '140px',
    }),
    enabledCol: css({
      width: '100px',
    }),
  };
}
