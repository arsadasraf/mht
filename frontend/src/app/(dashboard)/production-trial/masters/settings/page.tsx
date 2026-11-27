'use client';

import React from 'react';
import ProductionMastersTab from '../../../../../modules/production-trial/components/ProductionMastersTab';

export default function ProductionSettingsPage() {
  return <ProductionMastersTab initialSubTab="settings" settingsSubTab="prefix" />;
}
