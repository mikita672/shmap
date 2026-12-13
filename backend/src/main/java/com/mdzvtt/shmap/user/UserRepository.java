package com.mdzvtt.shmap.user;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Integer> {
        String UNACCENTED_LIKE_TERM = "replace(replace(replace(unaccent(:term), '!', '!!'), '%', '!%'), '_', '!_')";

        String NAME_OR_USERNAME_CONTAINS_TERM = "  and (unaccent(concat(u.firstName, ' ', u.lastName)) ilike concat('%', "
                        + UNACCENTED_LIKE_TERM + ", '%') escape '!'\n"
                        + "       or unaccent(u.username) ilike concat('%', " + UNACCENTED_LIKE_TERM
                        + ", '%') escape '!')\n";

        String USERNAME_STARTS_WITH_TERM = "  and unaccent(u.username) ilike concat(" + UNACCENTED_LIKE_TERM
                        + ", '%') escape '!'\n";

        String EXACT_USERNAME_FIRST_THEN_A_TO_Z = """
                        order by case when lower(unaccent(u.username)) = lower(unaccent(:term)) then 0 else 1 end,
                                 lower(u.firstName), lower(u.lastName), lower(u.username), u.id
                        """;

        String NOT_BLOCKED_EITHER_WAY = """
                          and not exists (select b from UserBlock b
                                          where (b.blocker.id = :viewerId and b.blocked = u)
                                             or (b.blocker = u and b.blocked.id = :viewerId))
                        """;

        Optional<User> findByEmail(String email);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select u from User u where u.email = :email")
        Optional<User> findByEmailForUpdate(String email);

        Optional<User> findByUsername(String username);

        boolean existsByUsername(String username);

        boolean existsByUsernameAndIdNot(String username, Integer id);

        boolean existsByEmailAndIdNot(String email, Integer id);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select u from User u where u.id in :ids order by u.id")
        List<User> findAllByIdForUpdate(Collection<Integer> ids);

        @Query("""
                        select u from User u
                        where u.id <> :viewerId
                        """ + NAME_OR_USERNAME_CONTAINS_TERM + NOT_BLOCKED_EITHER_WAY
                        + EXACT_USERNAME_FIRST_THEN_A_TO_Z)
        List<User> search(Integer viewerId, String term, Limit limit);

        @Query("""
                        select u from User u
                        where u.id <> :viewerId
                        """ + USERNAME_STARTS_WITH_TERM + NOT_BLOCKED_EITHER_WAY + EXACT_USERNAME_FIRST_THEN_A_TO_Z)
        List<User> searchByUsername(Integer viewerId, String term, Limit limit);
}
