import {
  contactsToCandidates,
  contactToCandidate,
  mapBirthday,
  type ContactLike,
} from './contactMapping';

const contact = (overrides: Partial<ContactLike>): ContactLike => ({ id: 'c1', ...overrides });

describe('contactToCandidate', () => {
  it('maps name, nickname, job, company, department and city', () => {
    const candidate = contactToCandidate(
      contact({
        givenName: '  Robert ',
        familyName: 'Wenman',
        nickname: 'Bob',
        jobTitle: 'Designer',
        company: 'Acme',
        department: 'Product',
        addresses: [{ city: null }, { city: ' St. Paul ' }],
      }),
    );

    expect(candidate).toMatchObject({
      key: 'c1',
      photoRef: 'c1',
      birthdayWithoutYear: false,
      source: { importSource: 'contacts', externalIds: { contacts: 'c1' } },
      fields: {
        firstName: 'Robert',
        lastName: 'Wenman',
        preferredName: 'Bob',
        jobTitle: 'Designer',
        company: 'Acme',
        department: 'Product',
        locationCity: 'St. Paul',
        birthdate: null,
        tags: [],
        notes: null,
      },
    });
  });

  it('drops a nickname that only repeats the first name', () => {
    const candidate = contactToCandidate(contact({ givenName: 'Ann', nickname: 'ann' }));
    expect(candidate?.fields.preferredName).toBeNull();
  });

  it('splits the full name when the parts are missing', () => {
    expect(contactToCandidate(contact({ fullName: 'Maria de la Cruz' }))?.fields).toMatchObject({
      firstName: 'Maria',
      lastName: 'de la Cruz',
    });
    expect(contactToCandidate(contact({ fullName: 'Cher' }))?.fields).toMatchObject({
      firstName: 'Cher',
      lastName: null,
    });
  });

  it('skips contacts with no usable first name, and company-only contacts', () => {
    expect(contactToCandidate(contact({ familyName: 'Only' }))).toBeNull();
    expect(contactToCandidate(contact({ givenName: '   ' }))).toBeNull();
    expect(contactToCandidate(contact({ fullName: 'Acme Corp', company: 'Acme Corp' }))).toBeNull();
    expect(contactToCandidate(contact({ id: '', givenName: 'Ann' }))).toBeNull();
  });

  it('cuts text to the person form limits', () => {
    const candidate = contactToCandidate(
      contact({ givenName: 'A'.repeat(80), jobTitle: 'J'.repeat(300) }),
    );
    expect(candidate?.fields.firstName).toHaveLength(50);
    expect(candidate?.fields.jobTitle).toHaveLength(200);
  });

  it('flags a birthday that has no year', () => {
    const candidate = contactToCandidate(
      contact({ givenName: 'Ann', birthday: { month: 5, day: 4 } }),
    );
    expect(candidate?.fields.birthdate).toBeNull();
    expect(candidate?.birthdayWithoutYear).toBe(true);
  });
});

describe('mapBirthday', () => {
  it('formats a full birthday with month 1-12', () => {
    expect(mapBirthday(contact({ birthday: { year: 1990, month: 1, day: 9 } }))).toEqual({
      birthdate: '1990-01-09',
      hadBirthday: false,
    });
  });

  it('reads the Android birthday from the dates list', () => {
    const c = contact({
      dates: [
        { label: 'anniversary', date: { year: 2015, month: 6, day: 20 } },
        { label: 'Birthday', date: { year: 1985, month: 12, day: 31 } },
      ],
    });
    expect(mapBirthday(c).birthdate).toBe('1985-12-31');
  });

  it('treats placeholder years, impossible dates and future dates as not storable', () => {
    expect(mapBirthday(contact({ birthday: { year: 1604, month: 3, day: 2 } }))).toEqual({
      birthdate: null,
      hadBirthday: true,
    });
    expect(mapBirthday(contact({ birthday: { year: 1990, month: 2, day: 30 } })).birthdate).toBe(
      null,
    );
    expect(mapBirthday(contact({ birthday: { year: 2999, month: 1, day: 1 } })).birthdate).toBe(
      null,
    );
  });

  it('reports no birthday when there is none', () => {
    expect(mapBirthday(contact({}))).toEqual({ birthdate: null, hadBirthday: false });
  });
});

describe('contactsToCandidates', () => {
  it('drops unusable contacts and repeated ids', () => {
    const result = contactsToCandidates([
      contact({ id: 'a', givenName: 'Ann' }),
      contact({ id: 'b', familyName: 'Nobody' }),
      contact({ id: 'a', givenName: 'Ann again' }),
      contact({ id: 'c', givenName: 'Cat' }),
    ]);
    expect(result.map((c) => c.key)).toEqual(['a', 'c']);
  });
});
