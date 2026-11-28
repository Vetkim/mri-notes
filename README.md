# MRI 물리 공부 노트

사이트: https://vetkim.github.io/mri-notes/

## 노트를 갱신하는 법 (사람·AI 공통)

**루트의 `index.html` 하나만** 최신 노트(탭이 들어 있는 단일 HTML 전체)로 바꿔서 `main`에 올리면 됩니다.
올라가면 깃허브가 `build.mjs`를 돌려 탭마다 한 페이지씩 나눈 사이트를 자동으로 다시 만들어 공개합니다(1~2분).

- `index.html` 말고 다른 파일은 건드리지 마세요 (`build.mjs`, `.github/`).
- `index.html`은 일부가 아니라 **파일 전체**여야 합니다. 탭 막대(`<div class="tabbar">`)와 탭 본문(`<section class="tabpane" id="tab-…">`) 구조를 유지하세요. 구조가 깨지면 빌드가 실패하고 사이트는 이전 상태로 남습니다.
- 이 저장소에는 물리 노트 말고 다른 것을 올리지 않습니다.
