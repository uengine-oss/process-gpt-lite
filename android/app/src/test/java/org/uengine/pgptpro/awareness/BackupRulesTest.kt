package org.uengine.pgptpro.awareness

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** 상시 상황인식's files are left out of the backup and of moving to a new phone: what was heard never leaves the phone that way (AW-J). */
class BackupRulesTest {
    private fun read(p: String) = File(p).readText()

    @Test fun theManifestNamesBothRuleFiles() {
        val m = read("src/main/AndroidManifest.xml")
        assertTrue(m.contains("android:dataExtractionRules=\"@xml/data_extraction_rules\""))
        assertTrue(m.contains("android:fullBackupContent=\"@xml/backup_rules\""))
    }

    @Test fun cloudBackupDeviceTransferAndOldBackupLeaveThemOut() {
        val rules = read("src/main/res/xml/data_extraction_rules.xml")
        for (part in listOf("cloud-backup", "device-transfer")) {
            val body = rules.substringAfter("<$part>").substringBefore("</$part>")
            assertTrue(part, body.contains("<exclude domain=\"file\" path=\"awareness/\" />"))
            assertTrue(part, body.contains("<exclude domain=\"sharedpref\" path=\"pgpt-awareness.xml\" />"))
        }
        val old = read("src/main/res/xml/backup_rules.xml")
        assertTrue(old.contains("<exclude domain=\"file\" path=\"awareness/\" />"))
        assertTrue(old.contains("<exclude domain=\"sharedpref\" path=\"pgpt-awareness.xml\" />"))
    }
}
