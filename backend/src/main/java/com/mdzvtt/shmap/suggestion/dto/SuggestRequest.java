package com.mdzvtt.shmap.suggestion.dto;

import com.mdzvtt.shmap.suggestion.RouteSuggestionSet;
import com.mdzvtt.shmap.validation.NoControlCharacters;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;

public record SuggestRequest(
        @Size(max = RouteSuggestionSet.MAX_NOTE_LENGTH, message = "Note must be at most 200 characters") @NoControlCharacters(multiline = true, message = "Note contains characters that aren't allowed") String note,

        @Valid NearRequest near) {

    public SuggestRequest {
        note = note == null || note.isBlank() ? null : note.strip();
    }
}
