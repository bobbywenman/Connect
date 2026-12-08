import * as ExpoContacts from 'expo-contacts';

import {
  getContactsAccess,
  loadContactPhotoUri,
  loadDeviceContacts,
  requestContactsAccess,
} from './contacts';

const mockGetAllDetails = jest.fn();
const mockGetDetails = jest.fn();

jest.mock('expo-contacts', () => ({
  ContactField: new Proxy({}, { get: (_target, name) => String(name).toLowerCase() }),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  Contact: Object.assign(
    jest.fn().mockImplementation((id: string) => ({ id, getDetails: mockGetDetails })),
    { getAllDetails: (...args: unknown[]) => mockGetAllDetails(...args) },
  ),
}));

const mockGetPermissions = jest.mocked(ExpoContacts.getPermissionsAsync);
const mockRequestPermissions = jest.mocked(ExpoContacts.requestPermissionsAsync);

const permission = (overrides: Record<string, unknown>) =>
  ({
    granted: false,
    status: 'denied',
    canAskAgain: true,
    expires: 'never',
    ...overrides,
  }) as unknown as ExpoContacts.ContactsPermissionResponse;

beforeEach(() => jest.clearAllMocks());

describe('contacts access', () => {
  it('reports granted, and whether access is limited', async () => {
    mockGetPermissions.mockResolvedValue(
      permission({ granted: true, status: 'granted', accessPrivileges: 'limited' }),
    );
    expect(await getContactsAccess()).toEqual({ state: 'granted', limited: true });

    mockRequestPermissions.mockResolvedValue(
      permission({ granted: true, status: 'granted', accessPrivileges: 'all' }),
    );
    expect(await requestContactsAccess()).toEqual({ state: 'granted', limited: false });
  });

  it('reports undetermined and denied', async () => {
    mockGetPermissions.mockResolvedValue(permission({ status: 'undetermined' }));
    expect(await getContactsAccess()).toEqual({ state: 'undetermined' });

    mockRequestPermissions.mockResolvedValue(permission({ canAskAgain: false }));
    expect(await requestContactsAccess()).toEqual({ state: 'denied', canAskAgain: false });
  });
});

describe('loadDeviceContacts', () => {
  const page = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: `c${from + i}`, givenName: 'X' }));

  it('fetches in pages of 200 until a short page', async () => {
    mockGetAllDetails
      .mockResolvedValueOnce(page(0, 200))
      .mockResolvedValueOnce(page(200, 200))
      .mockResolvedValueOnce(page(400, 100));

    const contacts = await loadDeviceContacts();

    expect(contacts).toHaveLength(500);
    expect(mockGetAllDetails).toHaveBeenCalledTimes(3);
    expect(mockGetAllDetails.mock.calls.map((c) => c[1])).toEqual([
      { limit: 200, offset: 0 },
      { limit: 200, offset: 200 },
      { limit: 200, offset: 400 },
    ]);
  });

  it('stops when a platform ignores the offset and repeats the same page', async () => {
    mockGetAllDetails.mockResolvedValue(page(0, 200));

    const contacts = await loadDeviceContacts();

    expect(contacts).toHaveLength(200);
    expect(mockGetAllDetails).toHaveBeenCalledTimes(2);
  });
});

describe('loadContactPhotoUri', () => {
  it('returns the image uri, or null without one', async () => {
    mockGetDetails.mockResolvedValueOnce({ image: 'file:///photo.jpg' });
    expect(await loadContactPhotoUri('c1')).toBe('file:///photo.jpg');
    mockGetDetails.mockResolvedValueOnce({});
    expect(await loadContactPhotoUri('c2')).toBeNull();
  });
});
