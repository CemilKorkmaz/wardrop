import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';
import { uploadProfileAvatar, uploadWardrobeImage, withSignedImageUrls, withSignedLookUrls } from '../lib/images';
import type { AvatarGender, BorrowRequest, Category, Friendship, ItemSource, LookItem, Outfit, Profile, WardrobeItem } from '../types';

const GUEST_KEY = 'wardrop_guest_data_v1';

const guestProfile: Profile = {
  id: 'guest',
  username: 'misafir',
  display_name: 'Misafir',
  bio: 'Kendi stilini keşfediyor.',
  avatar_color: '#D7A69E',
  closet_public: true,
};

const demoItems: WardrobeItem[] = [
  { id: 'demo-top', owner_id: 'guest', name: 'İpek dokulu bluz', category: 'top', color: '#EEE5DE', brand: 'Wardrop Demo', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-bottom', owner_id: 'guest', name: 'Yüksek bel mom jean', category: 'bottom', color: '#71869A', brand: 'Wardrop Demo', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-dress', owner_id: 'guest', name: 'Saten midi elbise', category: 'dress', color: '#B97E91', brand: 'Wardrop Demo', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
  { id: 'demo-shoes', owner_id: 'guest', name: 'Bej topuklu', category: 'shoes', color: '#C7A584', brand: 'Wardrop Demo', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
];

const elifProfile: Profile = {
  id: 'demo-elif',
  username: 'elifdemo',
  display_name: 'Elif',
  bio: 'Vintage ve pastel tonlar.',
  avatar_color: '#C98F80',
  closet_public: true,
};

const elifItems: WardrobeItem[] = [
  { id: 'elif-top', owner_id: 'demo-elif', owner_name: 'Elif', name: 'Pudra triko', category: 'top', color: '#DDB9BE', brand: 'Elif’in dolabı', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
  { id: 'elif-skirt', owner_id: 'demo-elif', owner_name: 'Elif', name: 'Krem saten etek', category: 'bottom', color: '#E7D8BE', brand: 'Elif’in dolabı', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
  { id: 'elif-bag', owner_id: 'demo-elif', owner_name: 'Elif', name: 'Mini bordo çanta', category: 'bag', color: '#7B3E4D', brand: 'Elif’in dolabı', notes: '', is_public: true, source: 'demo', created_at: new Date().toISOString() },
];

export interface NewItemInput {
  name: string;
  category: Category;
  color: string;
  brand?: string;
  notes?: string;
  is_public?: boolean;
  source: ItemSource;
  barcode?: string;
  base64?: string;
  imageMimeType?: 'image/jpeg' | 'image/png';
  imageProcessed?: boolean;
  localUri?: string;
  remoteImageUrl?: string;
}

interface WardrobeContextValue {
  authReady: boolean;
  session: Session | null;
  isGuest: boolean;
  loading: boolean;
  profile: Profile | null;
  avatarGender: AvatarGender;
  setAvatarGender: (gender: AvatarGender) => Promise<void>;
  items: WardrobeItem[];
  outfits: Outfit[];
  friends: Profile[];
  incomingRequests: Friendship[];
  outgoingRequests: Friendship[];
  borrowRequests: BorrowRequest[];
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string, username: string) => Promise<void>;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  addItem: (input: NewItemInput) => Promise<WardrobeItem>;
  deleteItem: (id: string) => Promise<void>;
  toggleItemVisibility: (item: WardrobeItem) => Promise<void>;
  saveOutfit: (name: string, look: LookItem[], isPublic: boolean) => Promise<void>;
  deleteOutfit: (id: string) => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updateProfileAvatar: (base64: string) => Promise<string>;
  searchProfiles: (query: string) => Promise<Profile[]>;
  sendFriendRequest: (profile: Profile) => Promise<void>;
  respondFriendRequest: (id: string, accept: boolean) => Promise<void>;
  removeFriend: (friendId: string) => Promise<void>;
  getFriendItems: (friend: Profile) => Promise<WardrobeItem[]>;
  getFriendWardrobe: (friendId: string) => Promise<{ profile: Profile | null; items: WardrobeItem[] }>;
  requestBorrow: (item: WardrobeItem, message: string) => Promise<void>;
  respondBorrow: (id: string, status: 'accepted' | 'declined' | 'returned') => Promise<void>;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

export function useWardrobe() {
  const context = useContext(WardrobeContext);
  if (!context) throw new Error('useWardrobe must be used inside WardrobeProvider');
  return context;
}

function toLookItem(item: WardrobeItem, borrowed = false): LookItem {
  return {
    id: item.id,
    owner_id: item.owner_id,
    owner_name: item.owner_name,
    name: item.name,
    category: item.category,
    color: item.color,
    image_path: item.image_path,
    image_url: item.image_url,
    image_processed: item.image_processed,
    is_borrowed: borrowed,
  };
}

export { toLookItem };

export function WardrobeProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [avatarGender, setAvatarGenderState] = useState<AvatarGender>('female');
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<Friendship[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<Friendship[]>([]);
  const [borrowRequests, setBorrowRequests] = useState<BorrowRequest[]>([]);
  const userId = session?.user?.id;
  const loadingRef = useRef(false);
  const avatarGenderKey = userId ? `wardrop_avatar_gender_${userId}` : 'wardrop_avatar_gender_guest';

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(avatarGenderKey).then((stored) => {
      if (!mounted) return;
      if (stored === 'female' || stored === 'male') setAvatarGenderState(stored);
    }).catch(() => {});
    return () => { mounted = false; };
  }, [avatarGenderKey]);

  const setAvatarGender = useCallback(async (gender: AvatarGender) => {
    setAvatarGenderState(gender);
    await AsyncStorage.setItem(avatarGenderKey, gender);
  }, [avatarGenderKey]);

  const persistGuest = useCallback(async (next: { profile?: Profile; items?: WardrobeItem[]; outfits?: Outfit[] }) => {
    const currentRaw = await AsyncStorage.getItem(GUEST_KEY);
    const current = currentRaw ? JSON.parse(currentRaw) : {};
    await AsyncStorage.setItem(GUEST_KEY, JSON.stringify({ ...current, ...next }));
  }, []);

  const loadGuest = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem(GUEST_KEY);
      const saved = raw ? JSON.parse(raw) : {};
      setProfile(saved.profile ?? guestProfile);
      setItems(saved.items ?? demoItems);
      setOutfits(saved.outfits ?? []);
      setFriends([elifProfile]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setBorrowRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const pendingLoadRef = useRef(false);
  const loadCloud = useCallback(async function loadCloudInner() {
    if (!userId) return;
    if (loadingRef.current) {
      pendingLoadRef.current = true;
      return;
    }
    loadingRef.current = true;
    setLoading(true);
    try {
      let { data: profileData } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (!profileData) {
        const fallback = {
          id: userId,
          username: `w${userId.replace(/-/g, '').slice(0, 11)}`,
          display_name: session?.user.user_metadata?.display_name || 'Wardrop kullanıcısı',
          bio: '',
          avatar_color: '#D7A69E',
          closet_public: true,
        };
        const { data } = await supabase.from('profiles').upsert(fallback).select().single();
        profileData = data;
      }
      if (profileData) setProfile(profileData as Profile);

      const [{ data: itemRows }, { data: outfitRows }, { data: friendshipRows }, { data: borrowRows }] = await Promise.all([
        supabase.from('wardrobe_items').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
        supabase.from('outfits').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
        supabase.from('friendships').select('*').or(`requester_id.eq.${userId},addressee_id.eq.${userId}`).order('created_at', { ascending: false }),
        supabase.from('borrow_requests').select('*').or(`owner_id.eq.${userId},requester_id.eq.${userId}`).order('created_at', { ascending: false }),
      ]);

      const signedItems = await withSignedImageUrls((itemRows ?? []) as WardrobeItem[]);
      setItems(signedItems);

      const rawOutfits = (outfitRows ?? []) as Outfit[];
      const hydratedOutfits = await Promise.all(rawOutfits.map(async (outfit) => ({ ...outfit, look_data: await withSignedLookUrls(outfit.look_data ?? []) })));
      setOutfits(hydratedOutfits);

      const allFriendships = (friendshipRows ?? []) as Friendship[];
      const accepted = allFriendships.filter((f) => f.status === 'accepted');
      const incoming = allFriendships.filter((f) => f.status === 'pending' && f.addressee_id === userId);
      const outgoing = allFriendships.filter((f) => f.status === 'pending' && f.requester_id === userId);
      const relatedIds = Array.from(new Set(allFriendships.map((f) => f.requester_id === userId ? f.addressee_id : f.requester_id)));
      let profileMap = new Map<string, Profile>();
      if (relatedIds.length) {
        const { data: relatedProfiles } = await supabase.from('profiles').select('*').in('id', relatedIds);
        profileMap = new Map((relatedProfiles ?? []).map((p) => [p.id, p as Profile]));
      }
      setFriends(accepted.map((f) => profileMap.get(f.requester_id === userId ? f.addressee_id : f.requester_id)).filter(Boolean) as Profile[]);
      setIncomingRequests(incoming.map((f) => ({ ...f, profile: profileMap.get(f.requester_id) })));
      setOutgoingRequests(outgoing.map((f) => ({ ...f, profile: profileMap.get(f.addressee_id) })));

      const rawBorrows = (borrowRows ?? []) as BorrowRequest[];
      const borrowItemIds = Array.from(new Set(rawBorrows.map((r) => r.item_id)));
      const borrowProfileIds = Array.from(new Set(rawBorrows.flatMap((r) => [r.owner_id, r.requester_id])));
      const [{ data: borrowItems }, { data: borrowProfiles }] = await Promise.all([
        borrowItemIds.length ? supabase.from('wardrobe_items').select('*').in('id', borrowItemIds) : Promise.resolve({ data: [] }),
        borrowProfileIds.length ? supabase.from('profiles').select('*').in('id', borrowProfileIds) : Promise.resolve({ data: [] }),
      ]);
      const signedBorrowItems = await withSignedImageUrls((borrowItems ?? []) as WardrobeItem[]);
      const itemMap = new Map(signedBorrowItems.map((i) => [i.id, i]));
      const borrowProfileMap = new Map((borrowProfiles ?? []).map((p) => [p.id, p as Profile]));
      setBorrowRequests(rawBorrows.map((r) => ({ ...r, item: itemMap.get(r.item_id), requester: borrowProfileMap.get(r.requester_id), owner: borrowProfileMap.get(r.owner_id) })));
    } finally {
      loadingRef.current = false;
      setLoading(false);
      if (pendingLoadRef.current) {
        pendingLoadRef.current = false;
        void loadCloudInner();
      }
    }
  }, [session?.user?.user_metadata?.display_name, userId]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) setIsGuest(false);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (session) {
      setIsGuest(false);
      loadCloud();
    } else if (isGuest) {
      loadGuest();
    }
  }, [authReady, isGuest, loadCloud, loadGuest, session]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`wardrop-social-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => loadCloud())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'borrow_requests' }, () => loadCloud())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadCloud, userId]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, displayName: string, username: string) => {
    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) throw new Error('Kullanıcı adı 3–24 karakter olmalı; yalnızca küçük harf, rakam, nokta ve alt çizgi kullan.');
    const { data: existing } = await supabase.from('profiles').select('id').eq('username', cleanUsername).maybeSingle();
    if (existing) throw new Error('Bu kullanıcı adı alınmış. Başka bir tane dene.');
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim() } },
    });
    if (error) throw error;
    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: data.user.id,
        username: cleanUsername,
        display_name: displayName.trim() || 'Wardrop kullanıcısı',
        bio: '',
        avatar_color: '#D7A69E',
        closet_public: true,
      });
      if (profileError) throw profileError;
    }
    if (!data.session) throw new Error('Hesabın oluştu. E-postanı doğruladıktan sonra giriş yapabilirsin.');
  };

  const continueAsGuest = async () => {
    setIsGuest(true);
    await loadGuest();
  };

  const signOut = async () => {
    if (session) await supabase.auth.signOut();
    setIsGuest(false);
    setProfile(null);
    setItems([]);
    setOutfits([]);
    setFriends([]);
    router.replace('/');
  };

  const addItem = async (input: NewItemInput) => {
    if (isGuest) {
      const item: WardrobeItem = {
        id: `local-${Date.now()}`,
        owner_id: 'guest',
        name: input.name,
        category: input.category,
        color: input.color,
        brand: input.brand ?? '',
        image_url: input.base64 ? `data:${input.imageMimeType ?? 'image/jpeg'};base64,${input.base64}` : input.localUri ?? input.remoteImageUrl ?? null,
        image_processed: input.imageProcessed,
        notes: input.notes ?? '',
        is_public: input.is_public ?? true,
        source: input.source,
        barcode: input.barcode,
        created_at: new Date().toISOString(),
      };
      const next = [item, ...items];
      setItems(next);
      await persistGuest({ items: next });
      return item;
    }
    if (!userId) throw new Error('Oturum bulunamadı.');
    let imagePath: string | null = null;
    if (input.base64) imagePath = await uploadWardrobeImage(userId, input.base64, input.imageMimeType ?? 'image/jpeg', input.imageProcessed);
    const { data, error } = await supabase.from('wardrobe_items').insert({
      owner_id: userId,
      name: input.name,
      category: input.category,
      color: input.color,
      brand: input.brand ?? '',
      image_path: imagePath,
      remote_image_url: input.remoteImageUrl ?? null,
      notes: input.notes ?? '',
      is_public: input.is_public ?? true,
      source: input.source,
      barcode: input.barcode ?? null,
    }).select().single();
    if (error) throw error;
    const [signedItem] = await withSignedImageUrls([data as WardrobeItem]);
    const item = { ...signedItem, image_processed: input.imageProcessed ?? signedItem.image_processed };
    setItems((current) => [item, ...current]);
    return item;
  };

  const deleteItem = async (id: string) => {
    if (isGuest) {
      const next = items.filter((item) => item.id !== id);
      setItems(next);
      await persistGuest({ items: next });
      return;
    }
    const { error } = await supabase.from('wardrobe_items').delete().eq('id', id);
    if (error) throw error;
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const toggleItemVisibility = async (item: WardrobeItem) => {
    if (isGuest) {
      const next = items.map((i) => i.id === item.id ? { ...i, is_public: !i.is_public } : i);
      setItems(next);
      await persistGuest({ items: next });
      return;
    }
    const { error } = await supabase.from('wardrobe_items').update({ is_public: !item.is_public }).eq('id', item.id);
    if (error) throw error;
    setItems((current) => current.map((i) => i.id === item.id ? { ...i, is_public: !i.is_public } : i));
  };

  const saveOutfit = async (name: string, look: LookItem[], isPublic: boolean) => {
    const snapshot = await Promise.all(look.map(async (item) => {
      if (item.image_url?.startsWith('data:')) {
        if (!userId) return { ...item };
        const base64 = item.image_url.slice(item.image_url.indexOf(',') + 1);
        const mimeType = item.image_url.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
        const processed = item.image_processed ?? false;
        const path = await uploadWardrobeImage(userId, base64, mimeType, processed);
        return { ...item, image_path: path, image_url: null, image_processed: processed };
      }
      return { ...item, image_url: item.image_path ? null : item.image_url };
    }));
    if (isGuest) {
      const outfit: Outfit = { id: `look-${Date.now()}`, owner_id: 'guest', name, item_ids: look.map((i) => i.id), look_data: snapshot, is_public: isPublic, created_at: new Date().toISOString() };
      const next = [outfit, ...outfits];
      setOutfits(next);
      await persistGuest({ outfits: next });
      return;
    }
    if (!userId) throw new Error('Oturum bulunamadı.');
    const { data, error } = await supabase.from('outfits').insert({
      owner_id: userId,
      name,
      item_ids: look.map((i) => i.id),
      look_data: snapshot,
      is_public: isPublic,
    }).select().single();
    if (error) throw error;
    setOutfits((current) => [data as Outfit, ...current]);
  };

  const deleteOutfit = async (id: string) => {
    if (isGuest) {
      const next = outfits.filter((outfit) => outfit.id !== id);
      setOutfits(next);
      await persistGuest({ outfits: next });
      return;
    }
    const { error } = await supabase.from('outfits').delete().eq('id', id);
    if (error) throw error;
    setOutfits((current) => current.filter((outfit) => outfit.id !== id));
  };

  const updateProfile = async (patch: Partial<Profile>) => {
    if (!profile) return;
    const safePatch: Partial<Profile> = {};
    if (patch.display_name !== undefined) safePatch.display_name = patch.display_name.trim();
    if (patch.bio !== undefined) safePatch.bio = patch.bio.trim();
    if (patch.avatar_color !== undefined) safePatch.avatar_color = patch.avatar_color;
    if (patch.avatar_url !== undefined) safePatch.avatar_url = patch.avatar_url;
    if (patch.closet_public !== undefined) safePatch.closet_public = patch.closet_public;
    if (patch.username !== undefined) {
      const cleanUsername = patch.username.trim().replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) {
        throw new Error('Kullanıcı adı 3–24 karakter olmalı; yalnızca küçük harf, rakam, nokta ve alt çizgi kullan.');
      }
      if (!isGuest && cleanUsername !== profile.username) {
        const { data: existing } = await supabase.from('profiles').select('id').eq('username', cleanUsername).neq('id', profile.id).maybeSingle();
        if (existing) throw new Error('Bu kullanıcı adı alınmış. Başka bir tane dene.');
      }
      safePatch.username = cleanUsername;
    }
    const next = { ...profile, ...safePatch };
    if (isGuest) {
      setProfile(next);
      await persistGuest({ profile: next });
      return;
    }
    const { error } = await supabase.from('profiles').update(safePatch).eq('id', profile.id);
    if (error) {
      if (error.code === '23505') throw new Error('Bu kullanıcı adı alınmış. Başka bir tane dene.');
      throw error;
    }
    setProfile(next);
  };

  const updateProfileAvatar = async (base64: string) => {
    if (!profile) throw new Error('Profil bulunamadı.');
    if (isGuest || !userId) {
      const dataUri = `data:image/jpeg;base64,${base64}`;
      await updateProfile({ avatar_url: dataUri });
      return dataUri;
    }
    const url = await uploadProfileAvatar(userId, base64);
    await updateProfile({ avatar_url: url });
    return url;
  };

  const searchProfiles = async (query: string) => {
    if (isGuest || !userId) return [];
    const clean = query.trim().replace(/^@/, '').replace(/[%,()]/g, ' ').replace(/\s+/g, ' ').slice(0, 60);
    if (clean.length < 2) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`)
      .neq('id', userId)
      .limit(12);
    if (error) throw error;
    return (data ?? []) as Profile[];
  };

  const sendFriendRequest = async (target: Profile) => {
    if (!userId) throw new Error('Arkadaş eklemek için hesapla giriş yapmalısın.');
    if (target.id === userId) throw new Error('Kendine arkadaşlık isteği gönderemezsin.');

    const { data: existing } = await supabase
      .from('friendships')
      .select('*')
      .or(`and(requester_id.eq.${userId},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${userId})`)
      .maybeSingle();

    if (existing?.status === 'accepted') throw new Error('Bu kişi zaten arkadaşın.');
    if (existing?.status === 'pending') {
      if (existing.addressee_id === userId) {
        throw new Error('Bu kullanıcı sana zaten arkadaşlık isteği göndermiş. Gelen istekler bölümünden kabul edebilirsin.');
      }
      throw new Error('Bu kişiye zaten arkadaşlık isteği gönderdin.');
    }

    if (existing?.status === 'declined') {
      const { error } = await supabase.from('friendships').update({
        requester_id: userId,
        addressee_id: target.id,
        status: 'pending',
        responded_at: null,
        created_at: new Date().toISOString(),
      }).eq('id', existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('friendships').insert({
        requester_id: userId,
        addressee_id: target.id,
        status: 'pending',
      });
      if (error) {
        if (error.code === '23505') throw new Error('Bu kişiyle zaten bir arkadaşlık isteğin var.');
        throw error;
      }
    }
    await loadCloud();
  };

  const respondFriendRequest = async (id: string, accept: boolean) => {
    const { error } = await supabase.from('friendships').update({ status: accept ? 'accepted' : 'declined', responded_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
    await loadCloud();
  };

  const removeFriend = async (friendId: string) => {
    if (!userId) return;
    const { error } = await supabase.from('friendships').delete().or(`and(requester_id.eq.${userId},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${userId})`);
    if (error) throw error;
    await loadCloud();
  };

  const getFriendItems = async (friend: Profile) => {
    if (isGuest) return friend.id === 'demo-elif' ? elifItems : [];
    const { data, error } = await supabase.from('wardrobe_items').select('*').eq('owner_id', friend.id).eq('is_public', true).order('created_at', { ascending: false });
    if (error) throw error;
    const signed = await withSignedImageUrls((data ?? []) as WardrobeItem[]);
    return signed.map((item) => ({ ...item, owner_name: friend.display_name }));
  };

  const getFriendWardrobe = async (friendId: string) => {
    if (isGuest) {
      const profile = friendId === 'demo-elif' ? elifProfile : null;
      return { profile, items: profile ? elifItems : [] };
    }
    const [{ data: profileData }, { data: itemRows }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', friendId).maybeSingle(),
      supabase.from('wardrobe_items').select('*').eq('owner_id', friendId).eq('is_public', true).order('created_at', { ascending: false }),
    ]);
    const signed = await withSignedImageUrls((itemRows ?? []) as WardrobeItem[]);
    return {
      profile: (profileData ?? null) as Profile | null,
      items: signed.map((item) => ({ ...item, owner_name: (profileData as Profile | null)?.display_name })),
    };
  };

  const requestBorrow = async (item: WardrobeItem, message: string) => {
    if (isGuest) throw new Error('Ödünç isteği göndermek için hesapla giriş yapmalısın.');
    if (!userId) throw new Error('Oturum bulunamadı.');
    const { error } = await supabase.from('borrow_requests').insert({
      item_id: item.id,
      owner_id: item.owner_id,
      requester_id: userId,
      message,
      status: 'pending',
    });
    if (error) throw error;
    await loadCloud();
  };

  const respondBorrow = async (id: string, status: 'accepted' | 'declined' | 'returned') => {
    const { error } = await supabase.from('borrow_requests').update({ status }).eq('id', id);
    if (error) throw error;
    await loadCloud();
  };

  const value = useMemo<WardrobeContextValue>(() => ({
    authReady,
    session,
    isGuest,
    loading,
    profile,
    avatarGender,
    setAvatarGender,
    items,
    outfits,
    friends,
    incomingRequests,
    outgoingRequests,
    borrowRequests,
    signIn,
    signUp,
    continueAsGuest,
    signOut,
    refresh: session ? loadCloud : loadGuest,
    addItem,
    deleteItem,
    toggleItemVisibility,
    saveOutfit,
    deleteOutfit,
    updateProfile,
    updateProfileAvatar,
    searchProfiles,
    sendFriendRequest,
    respondFriendRequest,
    removeFriend,
    getFriendItems,
    getFriendWardrobe,
    requestBorrow,
    respondBorrow,
  }), [authReady, session, isGuest, loading, profile, avatarGender, setAvatarGender, items, outfits, friends, incomingRequests, outgoingRequests, borrowRequests]);

  return <WardrobeContext.Provider value={value}>{children}</WardrobeContext.Provider>;
}
