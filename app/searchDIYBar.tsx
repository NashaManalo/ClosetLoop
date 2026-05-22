// app/searchDIYBar.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { getAuth } from "firebase/auth";
import { collection, getDocs } from "firebase/firestore";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomNavBar from "./components/BottomNavBar";
import { getMainScreenTopPadding } from "./components/AppHeader";
import { db } from "../src/firebase/firebaseConfig";

// THEME
const PINK = "#DE638A";
const MAX_RECENT_SEARCHES = 10;

// TYPES
type UserResult = {
  id: string;
  username?: string;
  displayName?: string;
  photoURL?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
};

type PostResult = {
  id: string;
  userId?: string;
  images?: string[];
  description?: string;
  clothingType?: string;
  size?: string;
  condition?: string;
  category?: string;
  createdAt?: any;
  status?: string;
  isAvailable?: boolean;
  isLocked?: boolean;
};

function getAvailability(item: {
  status?: string;
  isAvailable?: boolean;
  isLocked?: boolean;
}) {
  const unavailable =
    item.isAvailable === false ||
    item.isLocked === true ||
    ["unavailable", "locked", "completed"].includes(
      String(item.status || "").toLowerCase()
    );

  return {
    label: unavailable ? "Unavailable" : "Available",
    badgeStyle: unavailable ? styles.unavailableBadge : styles.availableBadge,
  };
}

function getAccountDisplayName(item: UserResult) {
  return (
    item.displayName ||
    item.name ||
    `${item.firstName || ""} ${item.lastName || ""}`.trim() ||
    item.username ||
    "User"
  );
}

function getAccountUsername(item: UserResult) {
  return item.username?.trim() ? `@${item.username}` : "No username";
}

type DiyResult = {
  id: string;
  title?: string;
  description?: string;
  thumbnail?: string;
};

// SHUFFLE HELPER
function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function SearchDIYBar() {
  const router = useRouter();
  const uid = getAuth().currentUser?.uid || null;
  const insets = useSafeAreaInsets();

  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] =
    useState<"diy" | "accounts" | "posts">("diy");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Refresh
  const [refreshing, setRefreshing] = useState(false);

  // Dropdown visibility
  const [showType, setShowType] = useState(false);
  const [showSize, setShowSize] = useState(false);
  const [showCondition, setShowCondition] = useState(false);

  // Filters
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterType, setFilterType] = useState("All");
  const [filterSize, setFilterSize] = useState("All");
  const [filterCondition, setFilterCondition] = useState("All");

  // Show / Hide filters box
  const [showFilters, setShowFilters] = useState(false);

  // FILTER OPTIONS
  const CLOTHING_TYPES = [
    "All",
    "T-Shirt",
    "Shirt/Blouse",
    "Pants/Jeans",
    "Dress",
    "Skirt",
    "Jacket/Coat",
    "Hoodie/Sweater",
    "Footwear",
    "Accessories",
  ];

  const SIZES = ["All", "XS", "S", "M", "L", "XL", "XXL", "Custom"];
  const CONDITIONS = [
    "All",
    "New with tags",
    "Like new",
    "Gently used",
    "Used",
    "Well-worn",
  ];
  const CATEGORIES = ["All", "Swap", "Give away"];

  // Recent searches
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim().toLowerCase();
    if (!clean) return;

    setRecentSearches((prev) => {
      const filtered = prev.filter((i) => i.toLowerCase() !== clean);
      return [term.trim(), ...filtered].slice(0, MAX_RECENT_SEARCHES);
    });
  };

  // ðŸ”¥ REFRESH HANDLER
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(async () => {
      await fetchResults(true);
      setRefreshing(false);
    }, 600);
  }, []);
  // ðŸ” FETCH RESULTS (with randomization)
  const fetchResults = async (forceRandom = false) => {
    setLoading(true);

    try {
      const trimmed = query.trim().toLowerCase();

      // =========================
      // ACCOUNTS TAB
      // =========================
      if (activeTab === "accounts") {
        const snap = await getDocs(collection(db, "users"));
        let list: UserResult[] = snap.docs.map((u) => ({
          id: u.id,
          ...(u.data() as any),
        }));

        // hide own account
        list = list.filter((u) => u.id !== uid);

        if (trimmed) {
          list = list.filter((u) => {
            const name = getAccountDisplayName(u).toLowerCase();
            const usern = (u.username || "").toLowerCase();
            return name.includes(trimmed) || usern.includes(trimmed);
          });
        }

        // random suggestions
        list = shuffle(list).slice(0, 5);

        setResults(list);
      }

      // =========================
      // POSTS TAB
      // =========================
      else if (activeTab === "posts") {
        const snap = await getDocs(collection(db, "posts"));
        let list: PostResult[] = snap.docs
          .map((p) => ({
            id: p.id,
            ...(p.data() as any),
          }))
          .filter((p) => p.userId !== uid); // hide own posts

        // keywords
        list = list.filter((p) => {
          const q = trimmed;
          const desc = (p.description || "").toLowerCase();
          const type = (p.clothingType || "").toLowerCase();
          const cond = (p.condition || "").toLowerCase();
          const cat = (p.category || "").toLowerCase();
          const sz = (p.size || "").toLowerCase();

          const matchesQuery =
            !q ||
            desc.includes(q) ||
            type.includes(q) ||
            cond.includes(q) ||
            cat.includes(q) ||
            sz.includes(q);

          const matchesFilter =
            (filterCategory === "All" || p.category === filterCategory) &&
            (filterType === "All" || p.clothingType === filterType) &&
            (filterSize === "All" || p.size === filterSize) &&
            (filterCondition === "All" || p.condition === filterCondition);

          return matchesQuery && matchesFilter;
        });

        // Random or newest first
        if (forceRandom || query.trim() === "") {
          list = shuffle(list);
        } else {
          list.sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        }

        list = list.slice(0, 5);

        setResults(list);
      }

      // =========================
      // DIY TAB
      // =========================
      else if (activeTab === "diy") {
        const snap = await getDocs(collection(db, "diyPosts"));

        let list: DiyResult[] = snap.docs.map((d) => {
          const info = d.data() as any;
          return {
            id: d.id,
            title: info.title,
            description: info.description,
            thumbnail: info.thumbnail,
            createdAt: info.createdAt,
            updatedAt: info.updatedAt,
          };
        });

        if (trimmed) {
          list = list.filter((d) =>
            (d.title || "").toLowerCase().includes(trimmed)
          );
        }

        list = shuffle(list).slice(0, 5);

        setResults(list);
      }
    } catch (err) {
      console.log("Search error:", err);
    }

    setLoading(false);
  };

  // auto-trigger on dependencies
  useEffect(() => {
    fetchResults();
  }, [
    query,
    activeTab,
    filterCategory,
    filterType,
    filterSize,
    filterCondition,
  ]);

  const topPadding = getMainScreenTopPadding(insets.top);

  const handleRecentPress = (term: string) => {
    setQuery(term);
    saveRecentSearch(term);
  };

  const renderEmptyText = () => {
    if (loading) return null;

    if (activeTab === "accounts")
      return <Text style={styles.noResult}>No accounts found.</Text>;

    if (activeTab === "posts")
      return <Text style={styles.noResult}>No posts found.</Text>;

    return <Text style={styles.noResult}>No DIY posts found.</Text>;
  };

  return (
    <View style={styles.root}>
      <View style={[styles.container, { paddingTop: topPadding }]}>

        {/* ======================= */}
        {/* SEARCH BAR */}
        {/* ======================= */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color="#555" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search clothing, accounts, diy..."
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => {
              saveRecentSearch(query);
              fetchResults();
            }}
          />

          {/* CLEAR BUTTON */}
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery("")}>
              <Ionicons name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          )}

        </View>

        {/* ======================= */}
        {/* RECENT SEARCHES */}
        {/* ======================= */}
        {recentSearches.length > 0 && query.trim() === "" && (
          <View style={styles.recentContainer}>
            <Text style={styles.recentTitle}>Recent searches</Text>

            <View style={styles.recentChipsRow}>
              {recentSearches.map((term) => (
                <View key={term} style={styles.recentChip}>
                  <TouchableOpacity
                    style={styles.recentChipTextWrap}
                    onPress={() => handleRecentPress(term)}
                  >
                    <Ionicons name="time-outline" size={14} color="#555" />
                    <Text style={styles.recentChipText}>{term}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() =>
                      setRecentSearches((prev) =>
                        prev.filter((q) => q !== term)
                      )
                    }
                    style={styles.recentChipRemove}
                  >
                    <Ionicons name="close" size={12} color="#555" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ======================= */}
        {/* TABS */}
        {/* ======================= */}
        <View style={styles.tabRow}>
          {["diy", "accounts", "posts"].map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[
                styles.tab,
                activeTab === tab && styles.tabActive,
              ]}
              onPress={() => setActiveTab(tab as any)}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === tab && styles.tabTextActive,
                ]}
              >
                {tab === "diy"
                  ? "DIY"
                  : tab === "accounts"
                  ? "Accounts"
                  : "Posts"}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[
              styles.tab,
              styles.filterTab,
              activeTab === "posts" && showFilters && styles.tabActive,
              activeTab !== "posts" && styles.filterTabDisabled,
            ]}
            onPress={() => {
              if (activeTab !== "posts") return;
              setShowFilters((prev) => !prev);
            }}
            activeOpacity={activeTab === "posts" ? 0.8 : 1}
          >
            <Ionicons
              name="options-outline"
              size={15}
              color={
                activeTab === "posts" && showFilters
                  ? "#fff"
                  : activeTab === "posts"
                  ? PINK
                  : "#9ca3af"
              }
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.tabText,
                styles.filterTabText,
                activeTab === "posts" && showFilters && styles.tabTextActive,
                activeTab !== "posts" && styles.filterToggleTextDisabled,
              ]}
            >
              Filter
            </Text>
          </TouchableOpacity>
        </View>

        {/* ======================= */}
        {/* FILTER BOX */}
        {/* ======================= */}
        {activeTab === "posts" && showFilters && (
          <View style={styles.filtersContainer}>
            <View style={styles.filtersHeader}>
              <Text style={styles.filtersTitle}>Filter Posts</Text>
              <TouchableOpacity
                onPress={() => {
                  setFilterCategory("All");
                  setFilterType("All");
                  setFilterSize("All");
                  setFilterCondition("All");
                  setShowType(false);
                  setShowSize(false);
                  setShowCondition(false);
                }}
              >
                <Text style={styles.clearFiltersText}>Reset</Text>
              </TouchableOpacity>
            </View>

            {/* CATEGORY CHIPS */}
            <View style={styles.filterRow}>
              {CATEGORIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.filterChip,
                    filterCategory === c && styles.filterActive,
                  ]}
                  onPress={() => setFilterCategory(c)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      filterCategory === c && styles.filterTextActive,
                    ]}
                  >
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* CLOTHING TYPE */}
            <TouchableOpacity
              style={styles.dropdownHeader}
              onPress={() => setShowType(!showType)}
            >
              <Text style={styles.dropdownTitle}>
                Clothing Type: {filterType}
              </Text>
              <Ionicons
                name={showType ? "chevron-up" : "chevron-down"}
                size={20}
              />
            </TouchableOpacity>

            {showType && (
              <View style={styles.dropdownList}>
                {CLOTHING_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => {
                      setFilterType(t);
                      setShowType(false);
                    }}
                  >
                    <Text style={styles.dropdownItem}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* SIZE */}
            <TouchableOpacity
              style={styles.dropdownHeader}
              onPress={() => setShowSize(!showSize)}
            >
              <Text style={styles.dropdownTitle}>Size: {filterSize}</Text>
              <Ionicons
                name={showSize ? "chevron-up" : "chevron-down"}
                size={20}
              />
            </TouchableOpacity>

            {showSize && (
              <View style={styles.dropdownList}>
                {SIZES.map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => {
                      setFilterSize(s);
                      setShowSize(false);
                    }}
                  >
                    <Text style={styles.dropdownItem}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* CONDITION */}
            <TouchableOpacity
              style={styles.dropdownHeader}
              onPress={() => setShowCondition(!showCondition)}
            >
              <Text style={styles.dropdownTitle}>
                Condition: {filterCondition}
              </Text>
              <Ionicons
                name={showCondition ? "chevron-up" : "chevron-down"}
                size={20}
              />
            </TouchableOpacity>

            {showCondition && (
              <View style={styles.dropdownList}>
                {CONDITIONS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => {
                      setFilterCondition(c);
                      setShowCondition(false);
                    }}
                  >
                    <Text style={styles.dropdownItem}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}
        {/* ======================= */}
        {/* SUGGESTION LABEL */}
        {/* ======================= */}
        {query.trim() === "" && (
          <Text style={styles.suggestionLabel}>
            {activeTab === "accounts"
              ? "Suggested accounts"
              : activeTab === "posts"
              ? "Suggested posts"
              : "Suggested DIY tutorials"}
          </Text>
        )}

        {/* ======================= */}
        {/* RESULTS */}
        {/* ======================= */}
        {loading ? (
          <ActivityIndicator size="large" color={PINK} style={{ marginTop: 30 }} />
        ) : results.length === 0 ? (
          renderEmptyText()
        ) : (
          <>
            {/* ACCOUNTS */}
            {activeTab === "accounts" && (
              <FlatList
                key="accounts"
                data={results}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 16 }}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[PINK]}
                    tintColor={PINK}
                  />
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.accountCard}
                    onPress={() =>
                      router.push({
                        pathname: "/homeUserProfile",
                        params: { userId: item.id },
                      })
                    }
                  >
                    <Image
                      source={{
                        uri:
                          item.photoURL ||
                          "https://cdn-icons-png.flaticon.com/512/149/149071.png",
                      }}
                      style={styles.accountImage}
                    />
                    <View>
                      <Text style={styles.accountName}>
                        {getAccountDisplayName(item)}
                      </Text>
                      <Text style={styles.accountUsername}>
                        {getAccountUsername(item)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
              />
            )}

            {/* POSTS */}
            {activeTab === "posts" && (
              <FlatList
                key="posts"
                data={results}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 16 }}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[PINK]}
                    tintColor={PINK}
                  />
                }
                renderItem={({ item }) => (
                  (() => {
                    const availability = getAvailability(item);
                    return (
                  <TouchableOpacity
  activeOpacity={0.9}
  onPress={() =>
    router.push({
      pathname: "/searchPostDetail",
      params: { postId: item.id },
    })
  }
>

                    <View style={styles.postCard}>
                      {item.images?.[0] ? (
                        <Image source={{ uri: item.images[0] }} style={styles.postImage} />
                      ) : (
                        <View style={styles.postImagePlaceholder}>
                          <Ionicons name="image" size={22} color="#777" />
                        </View>
                      )}

                      <View style={{ flex: 1 }}>
                        <Text style={styles.postDesc} numberOfLines={2}>
                          {item.description || "No description"}
                        </Text>

                        <Text style={styles.postMeta} numberOfLines={1}>
                          ðŸ‘• {item.clothingType || "N/A"} | ðŸ“ {item.size || "N/A"} | ðŸ§µ{" "}
                          {item.condition || "N/A"}
                        </Text>

                        <Text style={styles.postCategory}>{item.category || "N/A"}</Text>

                        <View style={[styles.postStatusBadge, availability.badgeStyle]}>
                          <Text style={styles.postStatusText}>{availability.label}</Text>
                        </View>
                      </View>
                    </View>
                  </TouchableOpacity>
                    );
                  })()
                )}
              />
            )}

            {/* DIY */}
            {activeTab === "diy" && (
              <FlatList
                key="diy"
                data={results}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 16 }}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[PINK]}
                    tintColor={PINK}
                  />
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.diyCard}
                    onPress={() =>
                      router.push({
                        pathname: "/searchDiyDetail",
                        params: { diyId: item.id },
                      })
                    }
                  >
                    <Image
                      source={{
                        uri: item.thumbnail || "https://via.placeholder.com/100",
                      }}
                      style={styles.diyImage}
                    />

                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={styles.diyTitle}>
                        {item.title || "Untitled DIY"}
                      </Text>

                      <Text numberOfLines={2} style={styles.diyDesc}>
                        {item.description || "No description"}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
              />
            )}
          </>
        )}
      </View>

      {/* ======================= */}
      {/* BOTTOM NAVIGATION BAR */}
      {/* ======================= */}
      <BottomNavBar activeTab="diy" profileRoute="/profile" />

    </View>
  );
}

/* ====================================================== */
/*                       STYLES                           */
/* ====================================================== */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#fff" },
  container: { flex: 1, backgroundColor: "#fff", paddingHorizontal: 12 },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f2f2f2",
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  searchInput: { flex: 1, marginLeft: 8, paddingVertical: 8, fontSize: 14 },

  recentContainer: { marginBottom: 8 },
  recentTitle: { fontSize: 12, color: "#666", marginBottom: 4 },

  recentChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },

  recentChip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    backgroundColor: "#f3f4f6",
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 5,
  },

  recentChipTextWrap: { flexDirection: "row", alignItems: "center", paddingRight: 4 },

  recentChipText: { fontSize: 12, color: "#333" },

  recentChipRemove: {
    width: 18,
    height: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },

  tabRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
    gap: 8,
  },

  tab: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: "#f3f4f6",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  tabActive: { backgroundColor: PINK },
  tabText: { fontSize: 14, fontWeight: "600", color: "#333" },
  tabTextActive: { color: "#fff" },

  filterTab: {
    flexDirection: "row",
  },

  filterTabText: {
    fontSize: 13,
  },

  filterTabDisabled: {
    backgroundColor: "#f9fafb",
    borderWidth: 1,
    borderColor: "#e5e7eb",
  },

  filterToggleTextDisabled: {
    color: "#9ca3af",
  },

  filtersContainer: {
    backgroundColor: "#fff6fc",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#ffe2f1",
    marginBottom: 10,
  },

  filtersHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  filtersTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111",
  },

  clearFiltersText: {
    fontSize: 12,
    fontWeight: "700",
    color: PINK,
  },

  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },

  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    backgroundColor: "#f2f2f2",
    borderRadius: 20,
  },
  filterActive: { backgroundColor: PINK },
  filterText: { fontSize: 13, color: "#333" },
  filterTextActive: { color: "#fff", fontWeight: "600" },

  dropdownContainer: { marginTop: 6 },

  dropdownHeader: {
    backgroundColor: "#f9f9f9",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd",
    padding: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },

  dropdownTitle: { fontSize: 14, fontWeight: "600", color: "#111" },

  dropdownList: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 8,
    marginBottom: 10,
    paddingVertical: 6,
  },

  dropdownItem: { padding: 10, fontSize: 14, color: "#333" },

  suggestionLabel: { fontSize: 12, color: "#777", marginBottom: 6 },

  noResult: {
    textAlign: "center",
    marginTop: 30,
    fontSize: 14,
    color: "#777",
  },

  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: "#eee",
  },
  accountImage: { width: 50, height: 50, borderRadius: 999, marginRight: 12 },
  accountName: { fontSize: 15, fontWeight: "600", color: "#111" },
  accountUsername: { fontSize: 12, color: "#777" },

  postCard: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: "#fafafa",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#eee",
    marginVertical: 5,
  },

  postImage: { width: 100, height: 100, borderRadius: 10, marginRight: 10 },

  postImagePlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 10,
    backgroundColor: "#e5e7eb",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },

  postDesc: { fontSize: 14, fontWeight: "600", color: "#111" },
  postMeta: { fontSize: 12, color: "#555" },
  postCategory: {
    fontSize: 12,
    color: PINK,
    fontWeight: "600",
    marginTop: 4,
  },

  postStatusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    marginTop: 6,
  },

  availableBadge: {
    backgroundColor: "#dff3e4",
  },

  unavailableBadge: {
    backgroundColor: "#fde2e4",
  },

  postStatusText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#333",
  },

  diyCard: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#eee",
    marginVertical: 6,
  },
  diyImage: { width: 80, height: 80, borderRadius: 10, marginRight: 10 },

  diyTitle: { fontSize: 15, fontWeight: "600", color: "#111" },
  diyDesc: { fontSize: 13, color: "#555", marginTop: 4 },

  navBar: {
    height: 70,
    backgroundColor: "#fff0f6",
    borderTopWidth: 1,
    borderColor: "#f3d9f3",
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    paddingHorizontal: 10,
  },

  navItem: { flex: 1, justifyContent: "center", alignItems: "center" },

  navText: { fontSize: 12, marginTop: 2, color: "#444" },
});
