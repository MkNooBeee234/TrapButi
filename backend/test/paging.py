"""Optional UI test with disposable accounts from scripts/verify.sh."""
import os
import shutil
import subprocess
import time
from playwright.sync_api import sync_playwright

origin = os.environ["APP_ORIGIN"]
assert os.environ["NODE_ENV"] == "test" and origin.startswith("http://127.0.0.1:")
# Wait for a fresh authenticator interval after the administrator integration suite.
time.sleep(31 - time.time() % 30)
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1366, "height": 900})
    with page.expect_response(lambda r: r.url.endswith("/api/admin/accounts")):
        page.goto(origin + "/suppperrradmiiiinnnn", wait_until="domcontentloaded", timeout=60000)
    page.fill("[name=email]", os.environ["ADMIN_EMAIL"])
    page.fill("[name=password]", os.environ["TEST_PW"])
    code = subprocess.check_output([
        "node", "-e",
        'console.log(new (require("otpauth").TOTP)({secret:process.env.ADMIN_TOTP_SECRET}).generate())'
    ]).decode().strip()
    page.fill("[name=code]", code)
    page.click("[type=submit]")
    page.wait_for_selector(".metrics")
    assert page.locator("article").count() == 20
    page.get_by_role("button", name="Next", exact=True).click()
    assert page.locator("article").count() == 5
    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_role("searchbox").fill("sample11@example.invalid")
    assert page.locator("article").count() == 1
    assert "Sample 11" in page.locator("article").inner_text()
    assert page.evaluate("document.documentElement.scrollWidth <= 390")
    browser.close()
    print("Desktop paging and mobile filtered results passed")
