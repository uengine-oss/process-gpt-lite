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
    }
}
