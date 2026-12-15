import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import { getCurrentUser, requireCurrentUser } from '@/services/authService';
import { requireDb } from '@/firebaseConfig';
import { createId, todayKey } from '@/utils/date';
import type {
  Group,
  GroupIntervention,
  GroupMember,
  GroupMode,
  GroupRole,
} from '@/utils/types';

function secureInviteToken(){
 const random=globalThis.crypto?.getRandomValues?.(new Uint8Array(32));
 if(!random)throw new Error('Ouvrez Ling en HTTPS pour créer un lien sécurisé.');
 return Array.from(random,(value)=>value.toString(16).padStart(2,'0')).join('');
}
function invitePresentation(data:Record<string,unknown>){
 return {name:String(data.name??'Groupe Ling'),description:String(data.description??''),mode:String(data.mode??'shared_ling'),
 startDate:String(data.startDate??todayKey()),endDate:String(data.endDate??todayKey()),
 ...(typeof data.groupTarget==='number'?{groupTarget:data.groupTarget}:{}),
 ...(typeof data.reportDeadline==='string'?{reportDeadline:data.reportDeadline}:{}),toleranceMinutes:Number(data.toleranceMinutes)||0};
}
async function groupForInvitation(groupId:string){
 const user=requireCurrentUser(),db=requireDb(),snapshot=await getDoc(doc(db,'groups',groupId));
 if(!snapshot.exists())throw new Error('Groupe introuvable.');
 if(snapshot.data().ownerId!==user.uid){const member=await getDoc(doc(db,'groups',groupId,'members',user.uid));
 if(!member.exists()||member.data().status!=='active'||member.data().role!=='supervisor')throw new Error('Seul un responsable du groupe peut créer une invitation.');}
 return snapshot;
}

function normalizeGroup(id: string, data: Record<string, unknown>): Group {
  const startDate = String(data.startDate ?? todayKey());
  const endDate = String(data.endDate ?? startDate);
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    name: String(data.name ?? ''),
    description: String(data.description ?? ''),
    mode: (data.mode as GroupMode) ?? 'shared_ling',
    calculationMode:
      data.calculationMode === 'cumulative' || data.calculationMode === 'common'
        ? data.calculationMode
        : 'comparative',
    displayMode: data.displayMode === 'bars' ? 'bars' : 'buttons',
    groupTarget:
      typeof data.groupTarget === 'number' ? data.groupTarget : undefined,
    startDate,
    endDate,
    sharedTaskId: typeof data.sharedTaskId === 'string' ? data.sharedTaskId : undefined,
    combinationId:
      typeof data.combinationId === 'string' ? data.combinationId : undefined,
    reportDeadline:
      typeof data.reportDeadline === 'string' ? data.reportDeadline : undefined,
    toleranceMinutes:
      typeof data.toleranceMinutes === 'number' ? data.toleranceMinutes : 0,
    rankingEnabled: Boolean(data.rankingEnabled),
    inviteToken:
      typeof data.inviteToken === 'string' ? data.inviteToken : undefined,
    inviteStatus:
      data.inviteStatus === 'revoked' ? 'revoked' : 'active',
    memberIds: Array.isArray(data.memberIds)
      ? data.memberIds.map(String)
      : [],
    membersCount: Number(data.membersCount ?? 1),
    createdAt: String(data.createdAt ?? todayKey()),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : undefined,
    personCategory: data.personCategory === 'beneficiary' ? 'beneficiary' : data.personCategory === 'actor' ? 'actor' : undefined,
    migrationWarnings: Array.isArray(data.migrationWarnings) ? data.migrationWarnings.map(String) : undefined,
  };
}

function sortGroups(groups: Group[]) {
  return groups.slice().sort((left, right) => {
    const byName = left.name.localeCompare(right.name, 'fr', { sensitivity: 'base' });
    if (byName !== 0) return byName;
    return right.createdAt.localeCompare(left.createdAt);
  });
}

export function subscribeGroups(
  onData: (groups: Group[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  const currentUser = getCurrentUser();
  if (!currentUser) {
    onData([]);
    return () => {};
  }
  const ownerId = currentUser.uid;
  const ownerQuery = query(
    collection(firestore, 'groups'),
    where('ownerId', '==', ownerId),
  );
  const memberQuery = query(
    collection(firestore, 'groups'),
    where('memberIds', 'array-contains', ownerId),
  );
  let ownerRows: Group[] = [];
  let memberRows: Group[] = [];
  const emit = () => {
    const merged = new Map<string, Group>();
    [...ownerRows, ...memberRows].forEach((group) => merged.set(group.id, group));
    onData(sortGroups(Array.from(merged.values())));
  };
  const stopOwner = onSnapshot(
    ownerQuery,
    (snapshot) => {
      ownerRows = snapshot.docs.map((item) =>
        normalizeGroup(item.id, item.data() as Record<string, unknown>),
      );
      emit();
    },
    (error) => onError?.(error),
  );
  const stopMember = onSnapshot(
    memberQuery,
    (snapshot) => {
      memberRows = snapshot.docs.map((item) =>
        normalizeGroup(item.id, item.data() as Record<string, unknown>),
      );
      emit();
    },
    (error) => onError?.(error),
  );
  return () => {
    stopOwner();
    stopMember();
  };
}

export function subscribeGroupById(
  groupId: string,
  onData: (group: Group | null) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    doc(firestore, 'groups', groupId),
    (snapshot) => {
      onData(
        snapshot.exists()
          ? normalizeGroup(snapshot.id, snapshot.data() as Record<string, unknown>)
          : null,
      );
    },
    (error) => onError?.(error),
  );
}

export async function saveGroup(input: {
  name: string;
  description: string;
  mode?: GroupMode;
  calculationMode?: Group['calculationMode'];
  displayMode?: Group['displayMode'];
  groupTarget?: number;
  startDate?: string;
  endDate?: string;
  sharedTaskId?: string;
  combinationId?: string;
  reportDeadline?: string;
  toleranceMinutes?: number;
  rankingEnabled?: boolean;
}): Promise<Group> {
  const user = requireCurrentUser();
  const name = input.name.trim();
  if (!name) throw new Error('Le nom du groupe est obligatoire.');
  const now = new Date().toISOString();
  const payload = {
    ownerId: user.uid,
    name,
    description: input.description.trim(),
    mode: input.mode ?? 'shared_ling',
    calculationMode: input.calculationMode ?? 'comparative',
    displayMode: input.displayMode ?? 'buttons',
    groupTarget: input.groupTarget,
    startDate: input.startDate ?? todayKey(),
    endDate: input.endDate ?? todayKey(),
    sharedTaskId: input.sharedTaskId,
    combinationId: input.combinationId,
    reportDeadline: input.reportDeadline,
    toleranceMinutes: input.toleranceMinutes ?? 0,
    rankingEnabled: Boolean(input.rankingEnabled),
    inviteToken: createId('invite'),
    inviteStatus: 'active',
    memberIds: [user.uid],
    membersCount: 1,
    createdAt: now,
    updatedAt: now,
  };
  const firestore = requireDb();
  const cleanPayload = Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined),
  );
  const reference = await addDoc(collection(firestore, 'groups'), cleanPayload);
  await setDoc(doc(firestore, 'groups', reference.id, 'members', user.uid), {
    groupId: reference.id,
    userId: user.uid,
    email: (user.email ?? '').toLowerCase(),
    displayName: user.displayName ?? '',
    role: 'supervisor',
    status: 'active',
    invitedAt: now,
    joinedAt: now,
  });
  return normalizeGroup(reference.id, cleanPayload);
}

export async function updateGroup(
  groupId: string,
  patch: Partial<
    Pick<
      Group,
      | 'name'
      | 'description'
      | 'mode'
      | 'calculationMode'
      | 'displayMode'
      | 'groupTarget'
      | 'startDate'
      | 'endDate'
      | 'sharedTaskId'
      | 'combinationId'
      | 'reportDeadline'
      | 'toleranceMinutes'
      | 'rankingEnabled'
    >
  >,
) {
  const firestore = requireDb();
  const cleanPatch = Object.fromEntries(
    Object.entries({
      ...patch,
      name: patch.name?.trim(),
      updatedAt: new Date().toISOString(),
    }).filter(([, value]) => value !== undefined),
  );
  await updateDoc(doc(firestore, 'groups', groupId), cleanPatch);
}

export async function deleteGroup(groupId: string) {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'groups', groupId));
}

export function subscribeGroupMembers(
  groupId: string,
  onData: (members: GroupMember[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'groups', groupId, 'members'),
    (snapshot) => {
      onData(
        snapshot.docs
          .map((item) => {
            const data = item.data() as Record<string, unknown>;
            return {
              id: item.id,
              groupId,
              userId: typeof data.userId === 'string' ? data.userId : undefined,
              email: String(data.email ?? ''),
              displayName:
                typeof data.displayName === 'string' ? data.displayName : undefined,
              role: (data.role as GroupRole) ?? 'member',
              status: (data.status as GroupMember['status']) ?? 'active',
              invitedAt: String(data.invitedAt ?? ''),
              joinedAt: typeof data.joinedAt === 'string' ? data.joinedAt : undefined,
              identityStatus: (data.identityStatus === 'confirmed' ? 'confirmed' : data.identityStatus === 'provisional' ? 'provisional' : undefined) as GroupMember['identityStatus'],
            };
          })
          .sort((left, right) => {
            if (left.role === 'supervisor' && right.role !== 'supervisor') return -1;
            if (right.role === 'supervisor' && left.role !== 'supervisor') return 1;
            return left.email.localeCompare(right.email);
          }),
      );
    },
    (error) => onError?.(error),
  );
}

export async function updateGroupMemberIdentity(
  groupId: string,
  memberId: string,
  identityStatus: 'provisional' | 'confirmed',
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'groups', groupId, 'members', memberId), {
    identityStatus,
    identityUpdatedAt: new Date().toISOString(),
  });
}

export async function inviteGroupMember(input: {
  groupId: string;
  email: string;
  role: GroupRole;
}) {
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error('Email obligatoire.');
  const firestore = requireDb();
  const group = await groupForInvitation(input.groupId);
  const token = secureInviteToken();
  const now = new Date().toISOString();
  await setDoc(doc(firestore, 'groups', input.groupId, 'members', token), {
    groupId: input.groupId,
    email,
    role: input.role,
    status: 'invited',
    invitedAt: now,
  });
  await setDoc(doc(firestore, 'groupInvites', token), {
    token,
    groupId: input.groupId,
    email,
    role: input.role,
    presentation:invitePresentation(group.data()),
    status: 'active',
    createdAt: now,
  });
  const membersCount = Number(group.data().membersCount ?? 1) + 1;
  await updateDoc(doc(firestore, 'groups', input.groupId), {
    membersCount,
    updatedAt: now,
  });

  const sharedTaskId = group.data().sharedTaskId;
  if (typeof sharedTaskId === 'string' && sharedTaskId) {
    try {
      const taskRef = doc(firestore, 'tasks', sharedTaskId);
      const taskSnapshot = await getDoc(taskRef);
      if (taskSnapshot.exists()) {
        const data = taskSnapshot.data() as Record<string, unknown>;
        const rawEmails = Array.isArray(data.sharedWithEmails)
          ? data.sharedWithEmails.map(String)
          : typeof data.sharedWithEmails === 'string'
            ? data.sharedWithEmails.split(',').map((value) => value.trim()).filter(Boolean)
            : [];
        const emails = Array.from(new Set([...rawEmails, email]));
        const nextMode = input.role === 'observer' ? 'read' : 'write';
        const modes = emails.map((entry) => {
          if (entry === email) return nextMode;
          const index = rawEmails.indexOf(entry);
          const existing = Array.isArray(data.sharedWithAccessModes)
            ? data.sharedWithAccessModes[index]
            : undefined;
          return existing === 'write' || existing === 'read_write' ? 'write' : 'read';
        });
        const writeEmails = emails.filter((_, index) => modes[index] !== 'read');
        await updateDoc(taskRef, {
          sharedWithEmails: emails,
          sharedWithWriteEmails: writeEmails,
          sharedWithAccessModes: modes,
        });
      }
    } catch (error) {
      console.warn('inviteGroupMember.shareLinkedTask', error);
    }
  }
  return token;
}

export async function createGroupInviteLink(groupId:string,role:GroupRole='member'){
 if(role==='supervisor')throw new Error('Invitez un superviseur nominativement par email.');
 const group=await groupForInvitation(groupId),token=secureInviteToken();
 await setDoc(doc(requireDb(),'groupInvites',token),{token,groupId,email:'',role,status:'active',createdAt:new Date().toISOString(),presentation:invitePresentation(group.data())});
 return token;
}
export async function getGroupInvite(token:string){
 const snapshot=await getDoc(doc(requireDb(),'groupInvites',token));if(!snapshot.exists())return null;
 const data=snapshot.data(),user=getCurrentUser();
 if(data.status!=='active'&&!(data.status==='accepted'&&user?.uid===data.acceptedBy))return null;
 if(data.expiresAt&&Date.parse(String(data.expiresAt))<=Date.now())return null;
 const groupId=String(data.groupId??'');
 const presentation=data.presentation&&typeof data.presentation==='object'?invitePresentation(data.presentation):undefined;
 return {token,groupId,email:String(data.email??''),role:(data.role as GroupRole)??'member',
 ...(presentation?{publicGroup:normalizeGroup(groupId,{...presentation,membersCount:0,memberIds:[],ownerId:''})}:{})};
}
export async function isCurrentGroupMember(groupId:string){
 const user=getCurrentUser();if(!user)return false;
 const row=await getDoc(doc(requireDb(),'groups',groupId,'members',user.uid));
 return row.exists()&&row.data().status==='active';
}

export async function acceptGroupInvite(token: string) {
  const user = requireCurrentUser();
  const firestore = requireDb();
  const invite = await getGroupInvite(token);
  if (!invite) throw new Error('Invitation expirée ou révoquée.');
  if (invite.email && invite.email.toLowerCase() !== user.email?.trim().toLowerCase()) {
    throw new Error('Cette invitation est destinée à une autre adresse e-mail.');
  }
  const now = new Date().toISOString();
  const added=await runTransaction(firestore,async(transaction)=>{
    const inviteRef=doc(firestore,'groupInvites',token),groupRef=doc(firestore,'groups',invite.groupId),memberRef=doc(groupRef,'members',user.uid);
    const [freshInvite,group,member]=await Promise.all([transaction.get(inviteRef),transaction.get(groupRef),transaction.get(memberRef)]);
    if(!group.exists())throw new Error('Groupe introuvable.');
    if(group.data().ownerId===user.uid||(member.exists()&&member.data().status==='active'))return false;
    if(!freshInvite.exists()||freshInvite.data().groupId!==invite.groupId||freshInvite.data().status!=='active'||(freshInvite.data().expiresAt&&Date.parse(freshInvite.data().expiresAt)<=Date.now()))throw new Error('Invitation expirée ou révoquée.');
    const email=String(freshInvite.data().email??'');if(email&&email.toLowerCase()!==user.email?.toLowerCase())throw new Error('Cette invitation est destinée à une autre adresse e-mail.');
    const role=freshInvite.data().role;
    if(!['member','observer','supervisor'].includes(role))throw new Error('Rôle d’invitation invalide.');
    transaction.set(memberRef,{groupId:invite.groupId,userId:user.uid,email:(user.email??email).toLowerCase(),displayName:user.displayName??'',role,status:'active',invitedAt:now,joinedAt:now,...(email?{identityStatus:'provisional'}:{})});
    const ids=Array.from(new Set([...(Array.isArray(group.data().memberIds)?group.data().memberIds:[]),group.data().ownerId,user.uid].filter(Boolean)));
    transaction.update(groupRef,{memberIds:ids,membersCount:ids.length,updatedAt:now});
    if(email)transaction.update(inviteRef,{status:'accepted',acceptedBy:user.uid,acceptedAt:now});
    else transaction.set(doc(inviteRef,'decisions',user.uid),{userId:user.uid,status:'accepted',at:now});
    return role as GroupRole;
  });
  if(!added)return invite.groupId;
  try {
    const groupSnapshot = await getDoc(doc(firestore, 'groups', invite.groupId));
    const sharedTaskId = groupSnapshot.data()?.sharedTaskId;
    const email = (user.email ?? invite.email).trim().toLowerCase();
    if (typeof sharedTaskId === 'string' && sharedTaskId && email) {
      const taskRef = doc(firestore, 'tasks', sharedTaskId);
      const taskSnapshot = await getDoc(taskRef);
      if (taskSnapshot.exists()) {
        const data = taskSnapshot.data() as Record<string, unknown>;
        const rawEmails = Array.isArray(data.sharedWithEmails)
          ? data.sharedWithEmails.map(String)
          : [];
        if (!rawEmails.includes(email)) {
          const emails = [...rawEmails, email];
          const existingWriters = Array.isArray(data.sharedWithWriteEmails) ? data.sharedWithWriteEmails : [];
          const modes = emails.map((entry) => (entry === email ? added !== 'observer' : existingWriters.includes(entry)) ? 'write' : 'read');
          await updateDoc(taskRef, {
            sharedWithEmails: emails,
            sharedWithWriteEmails: emails.filter((_, index) => modes[index] !== 'read'),
            sharedWithAccessModes: modes,
          });
        }
      }
    }
  } catch (shareError) {
    console.warn('acceptGroupInvite.shareLing', shareError);
  }

  return invite.groupId;
}

export async function setGroupMemberRole(
  groupId: string,
  memberId: string,
  role: GroupRole,
) {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'groups', groupId, 'members', memberId), {
    role,
  });
}

export async function removeGroupMember(groupId: string, memberId: string) {
  const firestore = requireDb();
  const member = await getDoc(doc(firestore, 'groups', groupId, 'members', memberId));
  const group = await getDoc(doc(firestore, 'groups', groupId));
  await deleteDoc(doc(firestore, 'groups', groupId, 'members', memberId));
  if (group.exists() && member.exists()) {
    const userId = member.data()?.userId;
    await updateDoc(doc(firestore, 'groups', groupId), {
      membersCount: Math.max(1, Number(group.data().membersCount ?? 2) - 1),
      ...(typeof userId === 'string' ? { memberIds: arrayRemove(userId) } : {}),
    });
  }
}

export async function getGroups(): Promise<Group[]> {
  const user = getCurrentUser();
  if (!user) return [];
  const firestore = requireDb();
  const [owned, member] = await Promise.all([
    getDocs(query(collection(firestore, 'groups'), where('ownerId', '==', user.uid))),
    getDocs(
      query(
        collection(firestore, 'groups'),
        where('memberIds', 'array-contains', user.uid),
      ),
    ),
  ]);
  const merged = new Map<string, Group>();
  [...owned.docs, ...member.docs].forEach((item) =>
    merged.set(item.id, normalizeGroup(item.id, item.data() as Record<string, unknown>)),
  );
  return sortGroups(Array.from(merged.values()));
}

export async function logGroupIntervention(input: {
  groupId: string;
  memberLabel: string;
  memberId?: string;
  type: GroupIntervention['type'];
  message: string;
}) {
  const firestore = requireDb();
  const user = requireCurrentUser();
  await addDoc(collection(firestore, 'groups', input.groupId, 'interventions'), {
    groupId: input.groupId,
    memberLabel: input.memberLabel,
    memberId: input.memberId,
    type: input.type,
    message: input.message,
    createdAt: new Date().toISOString(),
    actorEmail: user.email ?? '',
  });
}

export function subscribeGroupInterventions(
  groupId: string,
  onData: (rows: GroupIntervention[]) => void,
  onError?: (error: Error) => void,
) {
  const firestore = requireDb();
  return onSnapshot(
    collection(firestore, 'groups', groupId, 'interventions'),
    (snapshot) => {
      onData(
        snapshot.docs
          .map((item) => {
            const data = item.data() as Record<string, unknown>;
            return {
              id: item.id,
              groupId,
              memberId: typeof data.memberId === 'string' ? data.memberId : undefined,
              memberLabel: String(data.memberLabel ?? ''),
              type: (data.type as GroupIntervention['type']) ?? 'note',
              message: String(data.message ?? ''),
              createdAt: String(data.createdAt ?? ''),
              actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : undefined,
            };
          })
          .sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
      );
    },
    (error) => onError?.(error),
  );
}

export async function createGroupShareToken(groupId: string) {
  const firestore = requireDb();
  const token = createId('share');
  await setDoc(doc(firestore, 'groupShares', token), {
    token,
    groupId,
    status: 'active',
    createdAt: new Date().toISOString(),
  });
  return token;
}

export async function getGroupShare(token: string) {
  const firestore = requireDb();
  const snapshot = await getDoc(doc(firestore, 'groupShares', token));
  if (!snapshot.exists()) return null;
  const data = snapshot.data() as Record<string, unknown>;
  if (data.status !== 'active') return null;
  return { token, groupId: String(data.groupId ?? '') };
}

export type ReceivedGroupInvite = { token: string; groupId: string; createdAt: string };

export function subscribeReceivedGroupInvites(
  onChange: (invites: ReceivedGroupInvite[]) => void,
  onError: (error: Error) => void,
) {
  const email = getCurrentUser()?.email?.trim().toLowerCase();
  if (!email) {
    onChange([]);
    return () => {};
  }
  return onSnapshot(query(collection(requireDb(), 'groupInvites'), where('email', '==', email)), (snapshot) => {
    onChange(snapshot.docs.flatMap((row) => {
      const data = row.data();
      return data.status === 'active' && typeof data.groupId === 'string'
        ? [{ token: row.id, groupId: data.groupId, createdAt: String(data.createdAt ?? '') }]
        : [];
    }).sort((left, right) => right.createdAt.localeCompare(left.createdAt)));
  }, onError);
}

export async function declineGroupInvite(token: string) {
  const user = requireCurrentUser();
  const invite = await getGroupInvite(token);
  if (!invite) throw new Error('Cette invitation est indisponible.');
  if (invite.email && invite.email.toLowerCase() !== user.email?.trim().toLowerCase()) {
    throw new Error('Cette invitation est destinée à une autre adresse e-mail.');
  }
  const db = requireDb();
  const at = new Date().toISOString();
  if (invite.email) {
    await updateDoc(doc(db, 'groupInvites', token), { status: 'declined', declinedBy: user.uid, declinedAt: at });
  } else {
    await setDoc(doc(db, 'groupInvites', token, 'decisions', user.uid), { userId: user.uid, status: 'declined', at });
  }
}

export type GroupReportReview = { id: string; executionId: string; taskId: string; reviewerId: string; comment: string; at: string };

export function subscribeGroupReportReviews(groupId: string, onData: (reviews: GroupReportReview[]) => void, onError?: (error: Error) => void) {
  return onSnapshot(collection(requireDb(), 'groups', groupId, 'reportReviews'),
    (snapshot) => onData(snapshot.docs.map((row) => ({ ...row.data(), id: row.id } as GroupReportReview))), onError);
}

export async function validateGroupExecutionReport(groupId: string, executionId: string, taskId: string, comment: string) {
  const user = requireCurrentUser();
  const db = requireDb();
  const groupRef = doc(db, 'groups', groupId);
  const group = (await getDoc(groupRef)).data();
  if (!group) throw new Error('Groupe introuvable.');
  if (group.ownerId !== user.uid) {
    const member = (await getDoc(doc(groupRef, 'members', user.uid))).data();
    if (member?.role !== 'supervisor' || member.status !== 'active') throw new Error('La validation est réservée aux superviseurs.');
  }
  const combination = typeof group.combinationId === 'string' ? (await getDoc(doc(db, 'combinations', group.combinationId))).data() : undefined;
  if (taskId !== group.sharedTaskId && (!Array.isArray(combination?.memberIds) || !combination.memberIds.includes(taskId))) {
    throw new Error('Ce rapport est extérieur au groupe.');
  }
  const source = await getDoc(doc(db, 'tasks', taskId, 'executions', executionId));
  if (!source.exists() || ['draft', 'awaiting'].includes(String(source.data().reportStatus))) throw new Error('Ce rapport n’est pas encore transmis.');
  const reviewId = taskId + '_' + executionId;
  await setDoc(doc(groupRef, 'reportReviews', reviewId), {
    executionId, taskId, reviewerId: user.uid, comment: comment.trim(), at: new Date().toISOString(),
  });
}
