# build-apk 워크플로 보관본

이 폴더의 `build-apk.yml` 은 GitHub Actions 용 파일입니다.
Pickle GitHub 앱 토큰에는 `workflows` 권한이 없어 `.github/workflows/build-apk.yml` 로 직접 푸시할 수 없으므로,
아래 중 하나로 활성화하세요.

1. **Pickle GitHub 앱에 Workflows 권한 추가**: GitHub → Settings → Applications → Installed GitHub Apps → Pickle → Configure → Permissions → **Workflows: Read and write** 로 변경 → 알려 주면 에이전트가 그대로 푸시·실행합니다.
2. **GitHub 웹에서 파일 만들기**: 저장소 `schl410-hub/dk-radar` → Add file → Create new file → 파일 이름 `.github/workflows/build-apk.yml` →
   `android/github-workflows/build-apk.yml` 내용을 그대로 붙여넣고 Commit. (raw: https://raw.githubusercontent.com/schl410-hub/dk-radar/main/android/github-workflows/build-apk.yml)
