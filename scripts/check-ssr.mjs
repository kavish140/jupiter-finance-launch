import assert from "node:assert/strict";
import { createServer } from "node:http";
import puppeteer from "puppeteer";

// Only use a local fixture build. Never send test emails or write to a real project.
const origin = "http://127.0.0.1:8788";
const database = "http://127.0.0.1:9834";
const article = {
  id: "fixture", slug: "sample", title: "Sample & Finance", excerpt: "Local fixture",
  publishedAt: "2025-09-30T22:00:00Z", category: "Loans",
  body: "## A test heading\nReal article body\n</script><script>alert(1)</script>",
};
let reads = 0;
let adminReads = 0;
let failVideos = false;
const admin = { id: "fixture-admin", email_confirmed_at: article.publishedAt, app_metadata: { jupiter_admin: true } };
const member = { ...admin, id: "fixture-member", app_metadata: {}, user_metadata: { jupiter_admin: true } };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, database);
  if (url.pathname.startsWith("/auth/v1/")) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS" || url.pathname.endsWith("/logout")) return res.end("{}");
    if (url.pathname.endsWith("/token")) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const user = JSON.parse(body).email === "owner@example.test" ? admin : member;
      return res.end(JSON.stringify({ user, access_token: user.id, token_type: "bearer", expires_in: 3600, refresh_token: "fixture" }));
    }
    if (req.headers.authorization === "Bearer " + admin.id) return res.end(JSON.stringify(admin));
    if (req.headers.authorization === "Bearer " + member.id) return res.end(JSON.stringify(member));
    res.statusCode = 401;
    return res.end("{}");
  }
  if (url.pathname.endsWith("/job_applications")) {
    assert.equal(req.headers.authorization, "Bearer " + admin.id);
    adminReads++;
  }
  if (url.pathname.endsWith("/videos") && failVideos) {
    res.statusCode = 403;
    return res.end('{"message":"Fixture permission error"}');
  }
  // Simulate public content policies scoped to the anonymous role.
  if (["/rest/v1/posts", "/rest/v1/videos"].includes(url.pathname) &&
      req.headers.authorization === "Bearer " + admin.id) return res.end("[]");
  const slug = url.searchParams.get("slug");
  const data = url.pathname === "/rest/v1/posts"
    ? (!slug || slug === "eq.sample" ? [article] : [])
    : url.pathname === "/rest/v1/videos"
      ? [{ videoId: "abcdefghijk", title: "Test video", publishedAt: article.publishedAt }] : [];
  reads++;
  res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PATCH, DELETE" });
  res.end(JSON.stringify(data));
});
await new Promise(resolve => server.listen(9834, "127.0.0.1", resolve));
let browser;
try {
  const get = async (path, expected = 200) => {
    const response = await fetch(origin + path, {redirect:"manual"});
    assert.equal(response.status, expected, path + " returned " + response.status);
    return response;
  };
  const xml = await (await get("/sitemap.xml")).text();
  assert.doesNotMatch(xml, /\/admin|msme-loan-ad/);
  assert.match(xml, /\/blog\/sample/);
  const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => new URL(m[1]).pathname);
  assert.equal(paths.length, 19);
  paths.push("/admin", "/lp/msme-loan-ad");
  for (const path of paths) {
    const response = await get(path);
    const html = await response.text();
    assert.equal(html.split("</head>")[0].match(/<title[ >]/g)?.length, 1, path);
    assert.ok(html.includes('rel="canonical"'), path);
    assert.ok(html.includes('id="page-data"'), path);
    assert.doesNotMatch(html, /<!--\$!|<!--ssr-|<script>alert\(1\)/);
    if (path === "/") assert.match(html, /<h3[^>]*>Test video<\/h3>/);
    if (path === "/blog/sample") assert.match(html, /<p[^>]*>Real article body<\/p>/);
    if (path === "/admin") assert.match(response.headers.get("cache-control"), /no-store/);
    if (path === "/admin" || path.startsWith("/lp/")) assert.match(html, /noindex/);
  }
  assert.ok(reads > 0);
  await get("/missing",404);
  await get("/blog/absent",302);
  assert.equal((await get("/home_loan?src=test",301)).headers.get("location"),origin+"/home-loan?src=test");
  await get("/robots.txt");
  for (const [token, status] of [["",401],["invalid",401],[member.id,403],[admin.id,200]]) {
    const r = await fetch(origin + "/api/admin", {
      method:"POST", headers:token ? {Authorization:"Bearer " + token} : {},
      body: JSON.stringify({action:"session"})
    });
    assert.equal(r.status,status);
  }
  console.log("SSR, metadata, dynamic sitemap, redirects and error routes passed");
  browser = await puppeteer.launch({headless:true});
  const page = await browser.newPage();
  const failures = [];
  let sent = 0;
  page.on("pageerror", error => failures.push(error.message.slice(0,180)));
  page.on("console", message => {
    if (/hydration|Minified React error/i.test(message.text())) failures.push(message.text().slice(0,180));
  });
  await page.setRequestInterception(true);
  page.on("request", req => {
    const url = req.url();
    if (url.startsWith(origin + "/") || url.startsWith(database + "/") || url.startsWith("data:")) return req.continue();
    if (url === "https://api.emailjs.com/api/v1.0/email/send") {
      if (req.method() === "POST") sent++;
      return req.respond({status:200, headers:{"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"*"},body:"OK"});
    }
    return req.abort();
  });
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  for (const path of paths) {
    await page.goto(origin + path, {waitUntil:"networkidle2"});
    assert.ok(await page.title(),path);
    assert.deepEqual(failures,[],path+" "+failures.join(", "));
    if (path === "/") {
      for (const section of ["#home", "#contact"]) {
        await page.type(section+' input[placeholder="Your name"]',"Example");
        await page.type(section+' input[placeholder="Your phone number"]',"9000000000");
        await page.select(section+" select","Home Loan");
        await page.$eval(section+" form", form=>form.requestSubmit());
        await page.waitForFunction(selector=>document.querySelector(selector+" input").value==="",{timeout:4000},section);
      }
      assert.equal(sent,2);
    }
    if (path === "/admin") {
      await page.evaluate(() => sessionStorage.setItem("jff_admin_unlocked", "true"));
      await page.reload({waitUntil:"networkidle2"});
      await page.waitForSelector("#admin-email");
      await page.type("#admin-email","member@example.test");
      await page.type("#unlock-password","local-test");
      await page.click("button[type=submit]");
      await page.waitForSelector('[role="alert"]');
      assert.equal(adminReads,0);
      await page.reload({waitUntil:"networkidle2"});
      await page.type("#admin-email","owner@example.test");
      await page.type("#unlock-password","local-test");
      await page.click("button[type=submit]");
      await page.waitForSelector("aside button");
      failVideos = true;
      await page.reload({waitUntil:"networkidle2"});
      await page.waitForSelector("aside button");
      await page.click("aside nav button:nth-child(2)");
      await page.waitForSelector("#post-slug");
      await page.waitForSelector("h4");
      assert.equal(await page.$eval("h4", el => el.textContent), article.title);
      await page.click("aside nav button:nth-child(3)");
      await page.waitForSelector('[role="alert"] button');
      failVideos = false;
      await page.click('[role="alert"] button');
      await page.waitForSelector("h4");
      assert.equal(await page.$eval("h4", el => el.textContent), "Test video");
      assert.ok(adminReads > 0);
      // Return to the sidebar after the retry moved the mobile viewport down.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.click("aside > div:last-child button");
      await page.waitForSelector("#admin-email");
      await page.reload({waitUntil:"networkidle2"});
      await page.waitForSelector("#admin-email");
    }
  }
  assert.deepEqual(failures,[]);
  console.log("Hydration passed for",paths.length,"routes, including mock forms and session restoration");
} finally {
  await browser?.close();
  server.close();
}
