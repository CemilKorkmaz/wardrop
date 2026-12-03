export type Category = 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes' | 'bag' | 'accessory';
export type ItemSource = 'photo' | 'gallery' | 'barcode' | 'link' | 'demo';
export type AvatarGender = 'female' | 'male';
export type AvatarModel = AvatarGender | 'mannequin';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_color: string;
  avatar_url?: string | null;
  closet_public: boolean;
  created_at?: string;
}

export interface WardrobeItem {
  id: string;
  owner_id: string;
  name: string;
  category: Category;
  color: string;
  brand: string;
  image_path?: string | null;
  image_url?: string | null;
  remote_image_url?: string | null;
  image_processed?: boolean;
  notes: string;
  is_public: boolean;
  source: ItemSource;
  barcode?: string | null;
  created_at: string;
  owner_name?: string;
}

export interface LookItem {
  id: string;
  owner_id: string;
  owner_name?: string;
  name: string;
  category: Category;
  color: string;
  image_url?: string | null;
  image_path?: string | null;
  image_processed?: boolean;
  is_borrowed?: boolean;
}

export interface Outfit {
  id: string;
  owner_id: string;
  name: string;
  item_ids: string[];
  look_data: LookItem[];
  is_public: boolean;
  created_at: string;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  responded_at?: string | null;
  profile?: Profile;
}

export interface BorrowRequest {
  id: string;
  item_id: string;
  owner_id: string;
  requester_id: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined' | 'returned';
  created_at: string;
  item?: WardrobeItem;
  requester?: Profile;
  owner?: Profile;
}

export type RootTabParamList = {
  Wardrobe: undefined;
  Studio: { borrowedItem?: WardrobeItem } | undefined;
  Friends: undefined;
  Profile: undefined;
};