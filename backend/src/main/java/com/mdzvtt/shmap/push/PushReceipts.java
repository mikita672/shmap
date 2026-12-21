package com.mdzvtt.shmap.push;

import java.util.List;

public interface PushReceipts {
    List<PushReceipt> fetch(List<String> ticketIds);
}
