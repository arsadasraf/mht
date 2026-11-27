'use client';

import React from 'react';
import DispatchMastersTab from '../../../../../modules/dispatch/components/DispatchMastersTab';

export default function DispatchSettingsPage() {
  return <DispatchMastersTab initialSubTab="settings" settingsSubTab="prefix" />;
}
