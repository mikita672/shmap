package com.mdzvtt.shmap.token;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TokenRepository extends JpaRepository<Token, Integer> {
    @Query(value = """
                select t from Token t inner join User u\s
                on t.user.id = u.id\s
                where u.id = :id and (t.expired = false or t.revoked = false)
            """)

    List<Token> findAllValidTokenByUser(Integer id);

    Optional<Token> findByToken(String token);

    @Modifying
    @Query("delete from Token t where t.revoked = true or t.expiresAt < :now")
    int deleteRevokedOrExpired(Instant now);
}
