import { prisma } from '../config/db.config.js';

/**
 * Immutable Audit Logger Service (PostgreSQL + Prisma)
 * Append-only logging of critical operational changes, stage transitions, and security events.
 */
export const logAuditEvent = async ({
  req,
  action,
  module,
  entityId,
  entityType,
  entity,
  userId,
  userName,
  details,
  beforeData = null,
  afterData = null,
  notes = ''
}) => {
  try {
    const user = req?.user;
    const clientIp =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.socket?.remoteAddress ||
      '127.0.0.1';
    const userAgent = req?.headers?.['user-agent'] || 'system';
    const resolvedEntityType = entityType || entity || null;
    const resolvedModule =
      module ||
      (typeof resolvedEntityType === 'string' && /fg|bom|design|eco|drawing/i.test(resolvedEntityType)
        ? 'design'
        : 'system');
    const resolvedPerformedByName = user
      ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.name || user.email || 'System'
      : userName || 'System';
    const resolvedNotes =
      notes || (details ? (typeof details === 'string' ? details : JSON.stringify(details)) : null);

    await prisma.auditLog.create({
      data: {
        action: String(action || 'EVENT'),
        module: String(resolvedModule),
        entityId: entityId ? String(entityId) : null,
        entityType: resolvedEntityType ? String(resolvedEntityType) : null,
        performedById: user?.id || userId || null,
        performedByName: resolvedPerformedByName,
        performedByEmail: user?.email || 'system@machinehouse.local',
        role: user?.role?.name || (typeof user?.role === 'string' ? user.role : 'SYSTEM'),
        ipAddress: clientIp,
        userAgent,
        beforeDataSnapshot: beforeData ? JSON.parse(JSON.stringify(beforeData)) : undefined,
        afterDataSnapshot: afterData ? JSON.parse(JSON.stringify(afterData)) : undefined,
        notes: resolvedNotes
      }
    });
  } catch (error) {
    console.error('[Audit Service Error] Failed to write audit log:', error.message);
  }
};
