import type { Place } from "./trip";

const labels = {
  airport: "공항",
  accommodation: "숙소",
  transport: "교통",
  restaurant: "음식점",
  cafe: "카페",
  bar: "바·펍",
  market: "시장·마트",
  shopping: "쇼핑",
  culture: "박물관·공연",
  outdoors: "공원·자연",
  attraction: "관광지",
  activity: "체험·액티비티",
  wellness: "스파·온천",
  convenience: "편의시설",
  other: "기타",
} as const;

export type PlaceCategory = keyof typeof labels;

const keywords: ReadonlyArray<[PlaceCategory, RegExp]> = [
  ["airport", /공항|비행장|\bairports?\b/u],
  ["accommodation", /호텔|숙소|게스트하우스|호스텔|리조트|료칸|펜션|체크[ -]?인|체크[ -]?아웃|\b(hotels?|hostels?|resorts?|motels?|ryokan|check[ -]?(in|out))\b/u],
  ["transport", /기차역|지하철역|고속버스|버스[ -]?터미널|정류장|페리|선착장|렌터카|\b((train|railway|bus|subway|metro) station|ferry|car rental)\b/u],
  ["restaurant", /음식점|레스토랑|맛집|식당|피자|라멘|초밥|스시|버거|국수|딤섬|\b(restaurants?|pizzas?|pizzeria|ramen|sushi|burgers?|steakhouse|bistro)\b/u],
  ["cafe", /카페|커피|베이커리|빵집|디저트|아이스크림|\b(cafes?|coffee|baker(y|ies)|gelato|desserts?)\b/u],
  ["bar", /와인바|칵테일바|호프집|브루어리|이자카야|\b(pubs?|cocktail bar|wine bar|brewery|izakaya)\b/u],
  ["market", /재래시장|야시장|수산시장|(?<!스)마트|슈퍼마켓|편의점|\b(markets?|supermarkets?|grocery|convenience store)\b/u],
  ["shopping", /백화점|쇼핑|아울렛|의류점|기념품점|\b(department store|shopping mall|outlets?|clothing store|bookshop|bookstore)\b/u],
  ["culture", /박물관|미술관|전시회|공연장|오페라[ -]?하우스|극장|\b(museums?|art galler(y|ies)|opera house|theat(re|er)s?|concert hall)\b/u],
  ["outdoors", /공원|국립공원|식물원|해변|산책로|등산|폭포|\b(parks?|botanic(al)? gardens?|beach(es)?|waterfalls?|trail)\b/u],
  ["attraction", /전망대|전망탑|유적지|수족관|동물원|사찰|궁전|성당|\b(observator(y|ies)|viewpoints?|aquariums?|zoos?|temples?|palaces?|cathedrals?)\b/u],
  ["activity", /테마파크|놀이공원|서핑|스노클링|다이빙|쿠킹[ -]?클래스|\b(theme park|amusement park|surfing|snorkeling|diving|cooking class|walking tour)\b/u],
  ["wellness", /온천|스파(?!게티)|마사지|찜질방|\b(spas?|onsen|hot springs?|massage|saunas?)\b/u],
  ["convenience", /약국|병원|우체국|환전소|짐[ -]?보관|\b(pharmac(y|ies)|hospitals?|post office|currency exchange|luggage storage)\b/u],
];

function matchCategory(text: string | undefined): PlaceCategory {
  const normalized = text?.normalize("NFKD").replace(/\p{M}/gu, "").normalize("NFC").toLowerCase();
  if (!normalized) return "other";
  const matches = keywords.filter(([, pattern]) => pattern.test(normalized)).map(([category]) => category);
  // A specific venue takes precedence when a second word only describes its location.
  if (matches.includes("accommodation") && matches.every((category) => category === "airport" || category === "accommodation")) {
    return "accommodation";
  }
  if (matches.includes("activity") && matches.every((category) => category === "outdoors" || category === "activity")) {
    return "activity";
  }
  return matches.length === 1 ? matches[0] : "other";
}

export function classifyPlaceSearch(search: string) {
  const category = matchCategory(search);
  return category === "other" ? undefined : category;
}

export function classifyPlace(place: Place): PlaceCategory {
  const fromName = place.searchCategory ?? matchCategory(place.custom && !place.placeId ? place.name : undefined);
  return fromName !== "other" ? fromName : matchCategory(place.memo ?? place.note);
}

export function placeCategoryLabel(place: Place) {
  const category = place.category ?? classifyPlace(place);
  return category === "other" && place.custom ? "내 장소" : labels[category] ?? labels.other;
}
