package com.axelor.i18n;

import java.text.MessageFormat;

/** Stands in for the translations of Axelor, which live on its server: shows the text to translate, as Axelor does without one. */
public final class I18n {
    private I18n() {}

    public static String get(String message) {
        return message;
    }

    public static String get(String singular, String plural, int n) {
        String text = n > 1 ? plural : singular;
        return text != null && text.indexOf('{') > -1 ? MessageFormat.format(text, n) : text;
    }
}
