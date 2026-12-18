package com.mdzvtt.shmap.push;

import io.swagger.v3.oas.annotations.Hidden;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Hidden
@RestController
@RequestMapping("/internal/push-receipts")
@RequiredArgsConstructor
public class PushReceiptController {
    private final PushReceiptChecker pushReceiptChecker;

    @PostMapping("/check")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void check() {
        pushReceiptChecker.check();
    }
}
