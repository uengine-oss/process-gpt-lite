package org.uengine.pgptpro

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

// 길 안내 (spec android-app 「앱은 정해 둔 길 안내 앱만 연다」): AN-J NavAppsTest
class NavAppsTest {
    private val me = "org.uengine.pgptpro"

    @Test fun opensOnlyTheThreeAppsOfItsList() {
        assertEquals(listOf("naver", "kakaomap", "system"), NavApps.KNOWN.map { it.id })
        assertEquals("com.nhn.android.nmap", NavApps.app("naver")!!.pkg)
        assertEquals("net.daum.android.map", NavApps.app("kakaomap")!!.pkg)
        assertNull(NavApps.app("system")!!.pkg)
        // (the words as one line — a JSON line break is a space)
        assertEquals("강남역 스타벅스", NavApps.check("""{"app":"naver","query":"  강남역\n스타벅스 "}""")!!.query)
    }

    @Test fun refusesAnythingElseThePageHandsOver() {
        // an intent link, an app not on the list, no words, 101 characters, not JSON
        assertNull(NavApps.check("""{"app":"intent://x#Intent;component=org.uengine.pgptpro/.AlarmActivity;end","query":"a"}"""))
        assertNull(NavApps.check("""{"app":"tmap","query":"a"}"""))
        assertNull(NavApps.check("""{"app":"naver","query":"   "}"""))
        assertNull(NavApps.check("""{"app":"naver","query":"${"가".repeat(101)}"}"""))
        assertEquals(100, NavApps.check("""{"app":"naver","query":"${"가".repeat(100)}"}""")!!.query.length)
        assertNull(NavApps.check("not json"))
        assertNull(NavApps.check(null))
    }

    @Test fun buildsEachLinkInItsOfficialShape() {
        val naver = NavApps.app("naver")!!
        assertEquals("nmap://search?query=%EA%B0%95%EB%82%A8%EC%97%AD%20%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4&appname=org.uengine.pgptpro", NavApps.linkFor(naver, "강남역 스타벅스", me))
        assertEquals("kakaomap://search?q=%EC%97%AD%EC%82%BC%EC%97%AD", NavApps.linkFor(NavApps.app("kakaomap")!!, "역삼역", me))
        assertEquals("geo:0,0?q=%EB%8C%80%EC%A0%84%20%EA%B0%80%EB%9E%8C%EC%97%B0%EC%88%98%EC%9B%90", NavApps.linkFor(NavApps.app("system")!!, "대전 가람연수원", me))
    }

    @Test fun theWordsStayWordsInTheLink() {
        // 「역삼역&appname=evil」 is all search words; the caller's name stays this app's
        val link = NavApps.linkFor(NavApps.app("naver")!!, "역삼역&appname=evil", me)
        assertEquals("nmap://search?query=%EC%97%AD%EC%82%BC%EC%97%AD%26appname%3Devil&appname=org.uengine.pgptpro", link)
        assertEquals(1, Regex("&appname=").findAll(link).count())
        assertEquals("kakaomap://search?q=a%23b%3Fc%3Dd", NavApps.linkFor(NavApps.app("kakaomap")!!, "a#b?c=d", me))
    }

    @Test fun theStorePageOfAnAppOfTheList() {
        assertEquals(listOf("market://details?id=com.nhn.android.nmap", "https://play.google.com/store/apps/details?id=com.nhn.android.nmap"), NavApps.storeLinks("naver"))
        assertNull(NavApps.storeLinks("system"))
        assertNull(NavApps.storeLinks("evil"))
        // (바로 길 안내's 티맵 · 카카오내비 too)
        assertEquals("market://details?id=com.skt.tmap.ku", NavApps.storeLinks("tmap")!![0])
        assertEquals("market://details?id=com.locnall.KimGiSa", NavApps.storeLinks("kakaonavi")!![0])
    }

    // ---------- 바로 길 안내 (change android-nav-direct-route): AN-J RT ----------
    private val place = "\"name\":\"스타벅스 강남역점\",\"lat\":37.4979502,\"lon\":127.0276368,\"id\":\"1001\""
    private fun route(app: String, key: String? = null) = NavApps.checkRoute("{\"app\":\"$app\",$place${if (key != null) ",\"key\":\"$key\"" else ""}}")

    @Test fun aRouteOpensOnlyTheFiveAppsOfItsList() {
        assertEquals(listOf("naver", "kakaomap", "system", "tmap", "kakaonavi"), NavApps.ROUTE.map { it.id })
        assertEquals("com.skt.tmap.ku", NavApps.routeApp("tmap")!!.pkg)
        assertEquals("com.locnall.KimGiSa", NavApps.routeApp("kakaonavi")!!.pkg)
        val r = route("naver")!!
        assertEquals(listOf("스타벅스 강남역점", "1001"), listOf(r.name, r.placeId))
        assertNull(r.key)
        // a key handed over with an app that needs none is dropped
        assertNull(route("naver", "abcdefgh1234")!!.key)
        // 티맵 · 카카오내비 still open no search (openNav)
        assertNull(NavApps.check("""{"app":"kakaonavi","query":"a"}"""))
    }

    @Test fun aRouteRefusesAnythingElse() {
        assertNull(route("intent://x#Intent;end"))
        assertNull(route("evil"))
        assertNull(NavApps.checkRoute("""{"app":"naver","name":" ","lat":37.5,"lon":127.0}"""))
        assertNull(NavApps.checkRoute("{\"app\":\"naver\",\"name\":\"${"가".repeat(101)}\",\"lat\":37.5,\"lon\":127.0}"))
        assertNull(NavApps.checkRoute("""{"app":"naver","name":"a","lat":91,"lon":127.0}"""))
        assertNull(NavApps.checkRoute("""{"app":"naver","name":"a","lat":37.5,"lon":"x"}"""))
        assertNull(NavApps.checkRoute("""{"app":"naver","name":"a","lat":37.5}"""))
        // 티맵 · 카카오내비 without a key, or with something that is not one
        assertNull(route("tmap"))
        assertNull(route("tmap", "a&b=c d"))
        assertNull(route("kakaonavi", "short"))
        assertNull(NavApps.checkRoute("not json"))
        // a place id that is not Kakao's number is not used (the coordinates are)
        assertNull(NavApps.checkRoute("""{"app":"kakaomap","name":"a","lat":37.5,"lon":127.0,"id":"1;evil"}""")!!.placeId)
    }

    @Test fun buildsEachRouteInItsOfficialShape() {
        assertEquals("nmap://navigation?dlat=37.4979502&dlng=127.0276368&dname=%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4%20%EA%B0%95%EB%82%A8%EC%97%AD%EC%A0%90&appname=org.uengine.pgptpro",
            NavApps.routeLinkFor(route("naver")!!, me))
        assertEquals("kakaomap://place?id=1001", NavApps.routeLinkFor(route("kakaomap")!!, me))
        assertEquals("kakaomap://look?p=37.5,127", NavApps.routeLinkFor(NavApps.checkRoute("""{"app":"kakaomap","name":"a","lat":37.5,"lon":127.0}""")!!, me))
        assertEquals("geo:0,0?q=37.4979502,127.0276368(%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4%20%EA%B0%95%EB%82%A8%EC%97%AD%EC%A0%90)", NavApps.routeLinkFor(route("system")!!, me))
        assertEquals("https://apis.openapi.sk.com/tmap/app/routes?appKey=tmap-test-key-01&goalname=%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4%20%EA%B0%95%EB%82%A8%EC%97%AD%EC%A0%90&goalx=127.0276368&goaly=37.4979502&referrer=org.uengine.pgptpro",
            NavApps.routeLinkFor(route("tmap", "tmap-test-key-01")!!, me))
        // 카카오내비: no link — the Kakao SDK opens it (KakaoNavi.kt)
        assertNull(NavApps.routeLinkFor(route("kakaonavi", "kakao-native-key-01")!!, me))
        // the name stays a name: 「&goalx=1」 cannot move the destination
        val evil = NavApps.checkRoute("""{"app":"tmap","name":"a&goalx=1","lat":37.5,"lon":127.0,"key":"tmap-test-key-01"}""")!!
        assertEquals(1, Regex("&goalx=").findAll(NavApps.routeLinkFor(evil, me)!!).count())
        assertEquals("0.00001", NavApps.deg(0.00001))
    }
}
