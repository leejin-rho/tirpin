# Tripin

두 사람이 사용하는 여행 플래너. 홈에서 여러 여행을 만들고, 일정 탭에서 가장 최근에 본 여행을 연다.

## 로컬 실행

Node.js 20.9 이상에서 실행한다.

```sh
npm ci
npm run dev
```

브라우저에서 [localhost:3000](http://localhost:3000)을 연다. 날짜 탭은 전체 일정에서 해당 날짜로 스크롤한다. 장소 오른쪽 손잡이를 누르면 날짜와 순서를 변경할 수 있고, 데스크톱에서는 드래그도 가능하다. 장소별 지도 버튼은 Google Maps에서 해당 장소를 연다.

같은 계정으로 로그인하면 Supabase에서 직접 만든 여행과 참여 중인 여행을 불러온다. 기존에 계정별 브라우저 저장소에 저장한 개인 여행은 해당 브라우저에서 같은 계정으로 로그인하면 서버에 동기화한다. 소유 계정 정보가 없는 이전 개인 여행은 자동으로 가져오지 않는다.

## 내장 지도 설정

`NEXT_PUBLIC_GOOGLE_MAPS_ENABLED`의 기본값은 `false`다. 이 상태에서는 기존 브라우저 키가 설정되어 있어도 앱에서 Google Maps Platform API를 부르지 않는다. 목적지와 주소를 입력할 수 있고 장소·하루 동선 링크는 [Google Maps에서 연다](https://developers.google.com/maps/documentation/urls/get-started#terms-and-policies). 저장된 좌표가 있으면 직선 거리를 앱에서 계산한다.

내장 Google 지도와 핀, 도시·장소·주소 검색, 도보·자동차 경로 거리를 사용하려면 `NEXT_PUBLIC_GOOGLE_MAPS_ENABLED=true`와 `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`를 빌드 환경에 넣는다. 운영용 키에는 허용 웹사이트와 Maps JavaScript API·Places API (New)·Routes API를 제한한다. 운영 지도 ID는 `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`에 설정한다. 같은 페이지의 구간 거리는 출발지, 도착지, 이동 수단이 같은 경우 다시 요청하지 않는다. 경로를 조회할 수 없는 구간은 좌표로 직선 거리를 표시한다.

Tripin은 직접 입력한 장소 이름, 검색어, 일정 메모로 장소를 분류한다. 근거가 부족하면 기타로 표시한다. 분류는 일정 데이터와 함께 Supabase에 저장된다. 기존 장소는 기존 메모 등으로 바로 분류를 표시하고 다음에 일정이 저장될 때 분류도 동기화한다. Google API에서 분류를 가져오는 호출은 없다.

로컬 테스트에는 결제 계정이 없는 Maps Demo Key를 사용할 수 있다. Google은 데모 키를 평가와 테스트 용도로 허용한다. 표준 키로 내장 기능을 켜면 무료 제공량을 초과할 때 청구될 수 있다. Google Cloud에서 API별 할당량과 결제 계정의 다른 프로젝트 사용량을 확인한다. 예산 알림은 호출을 차단하지 않는다. [데모 프로젝트 약관](https://cloud.google.com/terms/maps-platform/demo-project-terms) · [할당량과 비용 관리](https://developers.google.com/maps/billing-and-pricing/manage-costs)

배포 URL은 `NEXT_PUBLIC_SITE_URL`에 설정하면 공유 이미지 주소에 반영된다.

```sh
npm run typecheck
npm run build
```

시드니 대표 사진은 [Wikimedia Commons의 Gibrate1 사진(CC0)](https://commons.wikimedia.org/wiki/File:Sydney_Harbour_including_Harbour_bridge_and_Opera_House.jpg)을 사용한다.

## 계정과 초대 링크

- `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`에는 프로젝트 주소와 브라우저 공개 키를 설정한다.
- 새 Supabase 프로젝트에는 [여행 공유](supabase/migrations/202612200001_shared_trips.sql), [계정 여행](supabase/migrations/202612210001_account_trips.sql), [대표 사진](supabase/migrations/202612210002_trip_covers.sql) 마이그레이션을 순서대로 적용한다. 운영 프로젝트에는 아직 적용하지 않은 파일만 실행한다.
- 이메일 제공자와 신규 회원가입을 활성화하고 Supabase 인증 설정의 Redirect URLs에 로컬 주소와 실제 서비스 주소를 등록한다. 기본 메일 발송은 Supabase 프로젝트 팀원 주소로 제한되므로, 일반 일행에게 인증 메일을 보내려면 커스텀 SMTP를 설정한다. [이메일·비밀번호 인증](https://supabase.com/docs/guides/auth/passwords) · [메일 발송 설정](https://supabase.com/docs/guides/auth/auth-smtp) · [리디렉션 주소 설정](https://supabase.com/docs/guides/auth/redirect-urls)
- 여행 화면에서 **일행 초대 → 초대 링크 만들기 → 초대 링크 복사**를 선택한다. 초대받은 사람은 링크를 열고 이메일로 회원가입하거나 로그인한 뒤 참여한다. 카톡에서 다른 기기로 공유하려면 두 사람이 열 수 있는 배포 주소에서 링크를 만든다.
- 공유 여행은 최대 두 계정이 참여하며 일정과 메모를 동기화한다. 다른 멤버가 먼저 저장한 경우 서버 일정이 자동으로 덮어쓰이지 않으며 화면에서 최신 일정 불러오기를 선택할 수 있다. 대표 사진은 여행 멤버가 접근할 수 있는 비공개 Storage 버킷에 저장한다. 이전에 올린 사진은 사진이 남아 있는 브라우저에서 해당 계정으로 열면 동기화한다.
